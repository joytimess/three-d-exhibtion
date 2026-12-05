'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { StereoEffect } from 'three/examples/jsm/effects/StereoEffect.js';
import { useFrame, useThree } from '@react-three/fiber';
import { STANDING_EYE_HEIGHT } from '@/lib/constants/exhibition';
import { getCameraSegmentIndex } from '@/lib/three/layout';
import { clampFrameDelta } from '@/lib/three/rpm';
import {
  acquireScreenWakeLock,
  applyDeviceOrientationToQuaternion,
  exitAppFullscreen,
  getScreenOrientationAngle,
} from '@/lib/vr/sensors';
import {
  useExhibitionStore,
  type CameraPose,
} from '@/stores/exhibitionStore';
import { useVrStore } from '@/stores/vrStore';

export const TELEPORT_FADE_DURATION_SEC = 0.2 as const;
export const GYRO_NO_DATA_TIMEOUT_MS = 2000 as const;
const DEFAULT_IPD_METERS = 0.064;

export interface VrStereoRendererProps {
  active: boolean;
  onPoseChange?: (pose: CameraPose) => void;
}

interface FadeSphereResources {
  geometry: THREE.SphereGeometry;
  material: THREE.MeshBasicMaterial;
}

export function computeTeleportFadeAlpha(
  elapsedSec: number,
  durationSec: number = TELEPORT_FADE_DURATION_SEC
): number {
  if (
    !Number.isFinite(elapsedSec) ||
    !Number.isFinite(durationSec) ||
    durationSec <= 0 ||
    elapsedSec <= 0 ||
    elapsedSec >= durationSec
  ) {
    return 0;
  }

  const half = durationSec / 2;
  const raw =
    elapsedSec <= half
      ? elapsedSec / half
      : (durationSec - elapsedSec) / half;
  return Math.min(1, Math.max(0, raw));
}

export function resetRendererAfterStereo(
  gl: Pick<THREE.WebGLRenderer, 'setScissorTest' | 'setViewport'>,
  width: number,
  height: number
): void {
  gl.setScissorTest(false);
  if (width > 0 && height > 0) {
    gl.setViewport(0, 0, width, height);
  }
}

function VrStereoRendererActive({
  onPoseChange,
}: {
  onPoseChange?: (pose: CameraPose) => void;
}): React.JSX.Element | null {
  const { gl, size } = useThree();
  const sizeRef = useRef({ width: size.width, height: size.height });
  sizeRef.current.width = size.width;
  sizeRef.current.height = size.height;

  const onPoseChangeRef = useRef(onPoseChange);
  onPoseChangeRef.current = onPoseChange;

  const stereoEffect = useMemo(() => {
    const effect = new StereoEffect(gl);
    effect.setEyeSeparation(DEFAULT_IPD_METERS);
    return effect;
  }, [gl]);

  const fadeMeshRef = useRef<THREE.Mesh>(null);
  const [fadeResources, setFadeResources] =
    useState<FadeSphereResources | null>(null);
  const fadeResourcesRef = useRef<FadeSphereResources | null>(null);
  fadeResourcesRef.current = fadeResources;

  // StrictMode-safe creation & disposal of comfort-fade sphere geometry/material
  useEffect(() => {
    const geometry = new THREE.SphereGeometry(0.35, 16, 12);
    const material = new THREE.MeshBasicMaterial({
      color: '#000000',
      side: THREE.BackSide,
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
    });
    const res: FadeSphereResources = { geometry, material };
    setFadeResources(res);

    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, []);

  // Keep StereoEffect sized to canvas dimensions
  useEffect(() => {
    stereoEffect.setSize(size.width, size.height);
  }, [stereoEffect, size.width, size.height]);

  // Restore full viewport & disable scissor test on VR exit
  useEffect(() => {
    // The ref holds one object that is mutated in place, so capturing it here
    // still yields the latest canvas size when the cleanup runs.
    const latestSize = sizeRef.current;
    return () => {
      resetRendererAfterStereo(gl, latestSize.width, latestSize.height);
      useVrStore.getState().setTeleportFade(0);
      useVrStore.getState().clearVrTeleport();
      void exitAppFullscreen();
    };
  }, [gl]);

  // Screen Wake Lock lifecycle with visibilitychange re-acquisition
  useEffect(() => {
    let cancelled = false;
    let wakeLock: WakeLockSentinel | null = null;

    const releaseWakeLock = () => {
      const current = wakeLock;
      wakeLock = null;
      if (current && !current.released) {
        void current.release().catch(() => undefined);
      }
    };

    const requestWakeLock = async () => {
      const sentinel = await acquireScreenWakeLock();
      if (!sentinel) {
        return;
      }
      if (cancelled || document.visibilityState === 'hidden') {
        void sentinel.release().catch(() => undefined);
        return;
      }
      wakeLock = sentinel;
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (!wakeLock || wakeLock.released) {
          void requestWakeLock();
        }
      } else {
        releaseWakeLock();
      }
    };

    void requestWakeLock();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      releaseWakeLock();
    };
  }, []);

  // 3DoF DeviceOrientation & screen orientation listeners (zero-allocation ref storage)
  const gyroRef = useRef({
    hasReading: false,
    alpha: 0,
    beta: 0,
    gamma: 0,
  });
  const screenAngleRef = useRef<number>(getScreenOrientationAngle());

  useEffect(() => {
    screenAngleRef.current = getScreenOrientationAngle();
    let fallbackTriggered = false;
    let watchdogTimer: ReturnType<typeof setTimeout> | null = null;

    const clearWatchdog = () => {
      if (watchdogTimer !== null) {
        clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
    };

    const triggerGyroFallback = (reason: string) => {
      if (fallbackTriggered) {
        return;
      }
      fallbackTriggered = true;
      clearWatchdog();
      useVrStore.getState().fallbackToNonVr(reason);
    };

    const handleOrientation = (event: DeviceOrientationEvent) => {
      if (
        typeof event.alpha !== 'number' ||
        typeof event.beta !== 'number' ||
        typeof event.gamma !== 'number'
      ) {
        if (
          !gyroRef.current.hasReading &&
          event.alpha === null &&
          event.beta === null &&
          event.gamma === null
        ) {
          triggerGyroFallback(
            'Sensor gyroscope tidak mengirim data — beralih ke Mode Non-VR'
          );
        }
        return;
      }
      clearWatchdog();
      gyroRef.current.alpha = event.alpha;
      gyroRef.current.beta = event.beta;
      gyroRef.current.gamma = event.gamma;
      gyroRef.current.hasReading = true;
    };

    const handleScreenOrientationChange = () => {
      screenAngleRef.current = getScreenOrientationAngle();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        clearWatchdog();
        useVrStore.getState().exitToSelect();
      }
    };

    watchdogTimer = setTimeout(() => {
      if (!gyroRef.current.hasReading) {
        triggerGyroFallback(
          'Sensor gyroscope tidak merespons — beralih ke Mode Non-VR'
        );
      }
    }, GYRO_NO_DATA_TIMEOUT_MS);

    window.addEventListener('deviceorientation', handleOrientation);
    window.addEventListener('orientationchange', handleScreenOrientationChange);
    window.addEventListener('keydown', handleKeyDown);
    window.screen?.orientation?.addEventListener?.(
      'change',
      handleScreenOrientationChange
    );

    return () => {
      clearWatchdog();
      window.removeEventListener('deviceorientation', handleOrientation);
      window.removeEventListener(
        'orientationchange',
        handleScreenOrientationChange
      );
      window.removeEventListener('keydown', handleKeyDown);
      window.screen?.orientation?.removeEventListener?.(
        'change',
        handleScreenOrientationChange
      );
    };
  }, []);

  // Scratch refs for zero allocations in useFrame
  const scratch = useMemo(
    () => ({
      euler: new THREE.Euler(0, 0, 0, 'YXZ'),
      pose: {
        position: [0, STANDING_EYE_HEIGHT, 4] as [number, number, number],
        yaw: 0,
        pitch: 0,
      } satisfies CameraPose,
    }),
    []
  );

  const teleportRef = useRef({
    active: false,
    token: 0,
    elapsed: 0,
    teleported: false,
    targetX: 0,
    targetY: STANDING_EYE_HEIGHT as number,
    targetZ: 4,
  });
  const lastReportedSegmentRef = useRef(-1);

  // Priority -1 runs BEFORE priority 0 (GazeReticle & VrLowerDock3D) so camera gyro
  // rotation and midpoint teleport are applied before reticle placement & raycasting.
  useFrame(({ camera: currentCamera }, rawDelta) => {
    const dt = clampFrameDelta(rawDelta);

    // 1. Apply 3DoF gyroscope orientation
    if (gyroRef.current.hasReading) {
      applyDeviceOrientationToQuaternion(
        currentCamera.quaternion,
        gyroRef.current.alpha,
        gyroRef.current.beta,
        gyroRef.current.gamma,
        screenAngleRef.current
      );
    }

    // 2. Step 0.2s teleport comfort fade & midpoint position swap
    const vrState = useVrStore.getState();
    const pending = vrState.pendingTeleport;
    const tp = teleportRef.current;

    if (pending && pending.token !== tp.token) {
      tp.token = pending.token;
      tp.targetX = pending.position[0];
      tp.targetY = pending.position[1];
      tp.targetZ = pending.position[2];

      if (pending.instant) {
        currentCamera.position.set(tp.targetX, tp.targetY, tp.targetZ);
        if (
          !gyroRef.current.hasReading &&
          typeof pending.yaw === 'number' &&
          Number.isFinite(pending.yaw)
        ) {
          scratch.euler.set(0, pending.yaw, 0, 'YXZ');
          currentCamera.quaternion.setFromEuler(scratch.euler);
        }
        tp.active = false;
        tp.elapsed = 0;
        tp.teleported = true;
        vrState.clearVrTeleport();
      } else {
        tp.active = true;
        tp.elapsed = 0;
        tp.teleported = false;
      }
    }

    let fadeAlpha = 0;
    if (tp.active) {
      tp.elapsed += dt;
      if (!tp.teleported && tp.elapsed >= TELEPORT_FADE_DURATION_SEC / 2) {
        currentCamera.position.set(tp.targetX, tp.targetY, tp.targetZ);
        tp.teleported = true;
      }
      if (tp.elapsed >= TELEPORT_FADE_DURATION_SEC) {
        tp.active = false;
        fadeAlpha = 0;
      } else {
        fadeAlpha = computeTeleportFadeAlpha(
          tp.elapsed,
          TELEPORT_FADE_DURATION_SEC
        );
      }
    }

    // Ensure camera world matrix is current before priority 0 raycasting
    currentCamera.updateMatrixWorld();

    const effectiveAlpha = Math.max(fadeAlpha, vrState.teleportFadeOpacity);
    const fadeMesh = fadeMeshRef.current;
    const fadeRes = fadeResourcesRef.current;
    if (fadeMesh && fadeRes) {
      if (fadeMesh.position && typeof fadeMesh.position.copy === 'function') {
        fadeMesh.position.copy(currentCamera.position);
      }
      fadeRes.material.opacity = effectiveAlpha;
      fadeMesh.visible = effectiveAlpha > 0.001;
    }

    // 3. Keep Sliding Window cameraSegment in sync
    const exhibitionState = useExhibitionStore.getState();
    const nextSeg = getCameraSegmentIndex(
      currentCamera.position.z,
      exhibitionState.segmentCount
    );
    if (nextSeg !== lastReportedSegmentRef.current) {
      lastReportedSegmentRef.current = nextSeg;
      exhibitionState.updateCameraZ(currentCamera.position.z);
    }

    // 4. Broadcast VR head pose to multiplayer with zero allocations
    const poseCb = onPoseChangeRef.current;
    if (poseCb) {
      scratch.euler.setFromQuaternion(currentCamera.quaternion, 'YXZ');
      scratch.pose.position[0] = currentCamera.position.x;
      scratch.pose.position[1] = currentCamera.position.y;
      scratch.pose.position[2] = currentCamera.position.z;
      scratch.pose.yaw = scratch.euler.y;
      scratch.pose.pitch = scratch.euler.x;
      poseCb(scratch.pose);
    }
  }, -1);

  // Priority 1 takes over R3F rendering AFTER priority 0 reticle/panels have positioned themselves
  useFrame(({ scene: currentScene, camera: currentCamera }) => {
    stereoEffect.render(currentScene, currentCamera);
  }, 1);

  if (!fadeResources) {
    return null;
  }

  return (
    <mesh
      ref={fadeMeshRef}
      name="Vr_Comfort_Fade"
      args={[fadeResources.geometry, fadeResources.material]}
      visible={false}
      renderOrder={1000}
      frustumCulled={false}
      dispose={null}
    />
  );
}

export function VrStereoRenderer({
  active,
  onPoseChange,
}: VrStereoRendererProps): React.JSX.Element | null {
  if (!active) {
    return null;
  }
  return <VrStereoRendererActive onPoseChange={onPoseChange} />;
}

'use client';

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import {
  BLENDER_NODE_NAMES,
  STANDING_EYE_HEIGHT,
} from '@/lib/constants/exhibition';
import {
  isColliderWallNodeName,
  isNavFloorNodeName,
} from '@/lib/three/blenderContract';
import { getCameraSegmentIndex } from '@/lib/three/layout';
import {
  resolveWalkClickTarget,
  type RayHitInfo,
} from '@/lib/three/navigation';
import { findSeatAnchor } from '@/lib/three/sofa';
import { SIT_TRANSITION_S } from '@/lib/three/seatFlow';
import { type CameraTween, sampleCameraTween } from '@/lib/three/cameraTween';
import { clampFrameDelta } from '@/lib/three/rpm';
import {
  useExhibitionStore,
  type CameraPose,
} from '@/stores/exhibitionStore';

export interface ForcedCameraTarget {
  position: [number, number, number];
  yaw?: number;
  instant?: boolean;
  /** Tween length for non-instant moves (default SIT_TRANSITION_S = 0.35 s). */
  durationS?: number;
  token: number;
}

export interface NonVrControlsProps {
  enabled: boolean;
  eyeHeight?: number;
  forcedTarget?: ForcedCameraTarget | null;
  onPoseChange?: (pose: CameraPose) => void;
  onMovementStateChange?: (isMoving: boolean) => void;
}

const DRAG_THRESHOLD_PX = 6;
const LOOK_SENSITIVITY = 0.004;
const MAX_PITCH_RAD = 1.2;
const MOVE_DAMPING = 7.0;
const ARRIVAL_EPSILON_SQ = 0.0004;

export function applyNonVrTouchAction(domElement: HTMLElement): () => void {
  const previous = domElement.style.touchAction;
  domElement.style.touchAction = 'none';
  return () => {
    domElement.style.touchAction = previous;
  };
}

function resolveHitNodeName(obj: THREE.Object3D): string {
  const seatAnchor = findSeatAnchor(obj);
  if (seatAnchor) {
    return seatAnchor.name;
  }
  let cursor: THREE.Object3D | null = obj;
  while (cursor) {
    const name = cursor.name;
    if (
      isColliderWallNodeName(name) ||
      isNavFloorNodeName(name) ||
      name === 'Gallery_Sofa_Visual' ||
      name.startsWith(BLENDER_NODE_NAMES.waypointPrefix) ||
      name.startsWith(BLENDER_NODE_NAMES.seatPrefix) ||
      name.startsWith('Slot_Model_') ||
      name.startsWith('Slot_Poster_')
    ) {
      return name;
    }
    cursor = cursor.parent;
  }
  return obj.name;
}

export function NonVrControls({
  enabled,
  eyeHeight = STANDING_EYE_HEIGHT,
  forcedTarget = null,
  onPoseChange,
  onMovementStateChange,
}: NonVrControlsProps): null {
  const { camera, gl, scene } = useThree();
  const activeModal = useExhibitionStore((s) => s.activeModal);
  const cameraReturnPose = useExhibitionStore((s) => s.cameraReturnPose);

  const yawRef = useRef(0);
  const pitchRef = useRef(0);
  const hasTargetRef = useRef(false);
  const tweenRef = useRef<CameraTween | null>(null);
  const wasMovingRef = useRef(false);
  const lastForcedTokenRef = useRef<number | null>(null);
  const draggingRef = useRef(false);
  const movedDuringDragRef = useRef(false);
  const pointerDownPosRef = useRef({ x: 0, y: 0 });
  const lastPointerPosRef = useRef({ x: 0, y: 0 });
  const lastReportedSegmentRef = useRef(-1);
  const prevModalRef = useRef(activeModal);
  const onPoseChangeRef = useRef(onPoseChange);
  onPoseChangeRef.current = onPoseChange;
  const onMovementStateChangeRef = useRef(onMovementStateChange);
  onMovementStateChangeRef.current = onMovementStateChange;

  const scratch = useMemo(
    () => ({
      raycaster: new THREE.Raycaster(),
      ndc: new THREE.Vector2(),
      euler: new THREE.Euler(0, 0, 0, 'YXZ'),
      targetPos: new THREE.Vector3(0, eyeHeight, 4),
      hitsBuffer: [] as RayHitInfo[],
      pose: {
        position: [0, eyeHeight, 4] as [number, number, number],
        yaw: 0,
        pitch: 0,
      } satisfies CameraPose,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Apply explicit camera transitions (e.g., sitting onto Seat_XX or standing up via HUD button)
  useEffect(() => {
    if (!forcedTarget || forcedTarget.token === lastForcedTokenRef.current) {
      return;
    }
    lastForcedTokenRef.current = forcedTarget.token;
    if (forcedTarget.instant) {
      tweenRef.current = null;
      camera.position.set(
        forcedTarget.position[0],
        forcedTarget.position[1],
        forcedTarget.position[2]
      );
      hasTargetRef.current = false;
      if (
        typeof forcedTarget.yaw === 'number' &&
        Number.isFinite(forcedTarget.yaw)
      ) {
        yawRef.current = forcedTarget.yaw;
        pitchRef.current = 0;
      }
      scratch.euler.set(pitchRef.current, yawRef.current, 0, 'YXZ');
      camera.quaternion.setFromEuler(scratch.euler);
      const store = useExhibitionStore.getState();
      const nextSeg = getCameraSegmentIndex(
        camera.position.z,
        store.segmentCount
      );
      lastReportedSegmentRef.current = nextSeg;
      store.updateCameraZ(camera.position.z);
      return;
    }

    // Timed tween (0.35 s by default). Yaw turns the short way; the walk-to-click
    // lerp is cancelled so the two paths never fight over the camera position.
    const toYaw =
      typeof forcedTarget.yaw === 'number' && Number.isFinite(forcedTarget.yaw)
        ? forcedTarget.yaw
        : null;
    hasTargetRef.current = false;
    tweenRef.current = {
      fromPos: camera.position.clone(),
      toPos: new THREE.Vector3(
        forcedTarget.position[0],
        forcedTarget.position[1],
        forcedTarget.position[2]
      ),
      fromYaw: yawRef.current,
      toYaw,
      elapsed: 0,
      duration: forcedTarget.durationS ?? SIT_TRANSITION_S,
    };
    if (toYaw !== null) {
      pitchRef.current = 0;
    }
  }, [forcedTarget, camera, scratch]);

  // Restore camera pose when closing Poster or 3D Inspection modal
  useEffect(() => {
    const wasInspecting = prevModalRef.current !== 'none';
    prevModalRef.current = activeModal;

    if (wasInspecting && activeModal === 'none' && cameraReturnPose) {
      tweenRef.current = null;
      camera.position.set(
        cameraReturnPose.position[0],
        cameraReturnPose.position[1],
        cameraReturnPose.position[2]
      );
      yawRef.current = cameraReturnPose.yaw;
      pitchRef.current = cameraReturnPose.pitch;
      hasTargetRef.current = false;
      scratch.euler.set(pitchRef.current, yawRef.current, 0, 'YXZ');
      camera.quaternion.setFromEuler(scratch.euler);
    }
  }, [activeModal, cameraReturnPose, camera, scratch]);

  useEffect(() => {
    const domElement = gl.domElement;
    if (!enabled || !domElement) {
      draggingRef.current = false;
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) {
        return;
      }
      draggingRef.current = true;
      movedDuringDragRef.current = false;
      pointerDownPosRef.current = { x: event.clientX, y: event.clientY };
      lastPointerPosRef.current = { x: event.clientX, y: event.clientY };
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!draggingRef.current) {
        return;
      }
      const dxTotal = event.clientX - pointerDownPosRef.current.x;
      const dyTotal = event.clientY - pointerDownPosRef.current.y;
      if (
        !movedDuringDragRef.current &&
        Math.hypot(dxTotal, dyTotal) > DRAG_THRESHOLD_PX
      ) {
        movedDuringDragRef.current = true;
      }

      const dx = event.clientX - lastPointerPosRef.current.x;
      const dy = event.clientY - lastPointerPosRef.current.y;
      lastPointerPosRef.current = { x: event.clientX, y: event.clientY };

      if (movedDuringDragRef.current) {
        yawRef.current -= dx * LOOK_SENSITIVITY;
        pitchRef.current = Math.min(
          MAX_PITCH_RAD,
          Math.max(-MAX_PITCH_RAD, pitchRef.current - dy * LOOK_SENSITIVITY)
        );
      }
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (!draggingRef.current) {
        return;
      }
      draggingRef.current = false;

      if (movedDuringDragRef.current) {
        return;
      }

      const rect = domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      scratch.ndc.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1
      );
      scratch.raycaster.setFromCamera(scratch.ndc, camera);
      const intersections = scratch.raycaster.intersectObjects(
        scene.children,
        true
      );

      scratch.hitsBuffer.length = 0;
      for (let i = 0; i < intersections.length; i++) {
        const hit = intersections[i];
        scratch.hitsBuffer.push({
          objectName: resolveHitNodeName(hit.object),
          point: hit.point,
          distance: hit.distance,
        });
      }

      const walkBounds = useExhibitionStore.getState().walkBounds;
      const resolved = resolveWalkClickTarget(
        scratch.hitsBuffer,
        walkBounds,
        eyeHeight
      );
      if (resolved) {
        scratch.targetPos.set(resolved[0], resolved[1], resolved[2]);
        hasTargetRef.current = true;
      }
    };

    const handlePointerCancel = () => {
      draggingRef.current = false;
    };

    const restoreTouchAction = applyNonVrTouchAction(domElement);

    domElement.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);

    return () => {
      restoreTouchAction();
      domElement.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [enabled, gl, camera, scene, eyeHeight, scratch]);

  useFrame((_, rawDelta) => {
    if (!enabled) {
      return;
    }

    const dt = clampFrameDelta(rawDelta);

    // Advance the timed tween before the quaternion is written, so yaw is not a frame late.
    const tween = tweenRef.current;
    if (tween) {
      tween.elapsed += dt;
      const sample = sampleCameraTween(tween, camera.position);
      if (sample.yaw !== null) {
        yawRef.current = sample.yaw;
      }
      if (sample.done) {
        tweenRef.current = null;
      }
    }

    scratch.euler.set(pitchRef.current, yawRef.current, 0, 'YXZ');
    camera.quaternion.setFromEuler(scratch.euler);

    if (!tween && hasTargetRef.current) {
      const alpha = 1 - Math.exp(-MOVE_DAMPING * dt);
      camera.position.lerp(scratch.targetPos, alpha);
      if (camera.position.distanceToSquared(scratch.targetPos) < ARRIVAL_EPSILON_SQ) {
        camera.position.copy(scratch.targetPos);
        hasTargetRef.current = false;
      }
    }

    if (hasTargetRef.current !== wasMovingRef.current) {
      wasMovingRef.current = hasTargetRef.current;
      onMovementStateChangeRef.current?.(hasTargetRef.current);
    }

    const store = useExhibitionStore.getState();
    const nextSeg = getCameraSegmentIndex(camera.position.z, store.segmentCount);
    if (nextSeg !== lastReportedSegmentRef.current) {
      lastReportedSegmentRef.current = nextSeg;
      store.updateCameraZ(camera.position.z);
    }

    const poseCb = onPoseChangeRef.current;
    if (poseCb) {
      scratch.pose.position[0] = camera.position.x;
      scratch.pose.position[1] = camera.position.y;
      scratch.pose.position[2] = camera.position.z;
      scratch.pose.yaw = yawRef.current;
      scratch.pose.pitch = pitchRef.current;
      poseCb(scratch.pose);
    }
  });

  return null;
}

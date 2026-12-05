'use client';

import React, {
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Text, useGLTF } from '@react-three/drei';
import {
  cloneObjectWithOwnedResources,
  disposeObject3D,
  disposeTexture,
} from '@/lib/three/dispose';
import { normalizeGlbToPedestal } from '@/lib/three/normalize';
import {
  clampFrameDelta,
  computeClipTimeScale,
  computeRotationStep,
} from '@/lib/three/rpm';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { useVrStore } from '@/stores/vrStore';
import { useNoticeStore } from '@/stores/noticeStore';
import { THEME_HEX } from '@/lib/constants/theme';
import { HERO_NODE_NAMES } from '@/lib/three/layoutCContract';
import type { BoothWithCategory, InteractionType, SpinAxis } from '@/types/database';
import { BoothErrorBoundary } from './BoothErrorBoundary';

export const VR_QUICK_CHAT_PRESETS = [
  'Halo semua!',
  'Karya ini keren!',
  'Lihat detail mekaniknya!',
  'Yuk duduk di sofa!',
] as const;

export type VrGazeAction =
  | { type: 'waypoint'; id: string }
  | { type: 'seat'; id: string }
  | { type: 'stand' }
  | { type: 'hero' }
  | { type: 'poster'; boothId: string }
  | { type: 'model'; boothId: string }
  | { type: 'rpm_delta'; delta: number }
  | { type: 'rpm_toggle' }
  | { type: 'quick_chat'; message: string }
  | { type: 'quick_chat_toggle' }
  | { type: 'close_panel' }
  | { type: 'exit_vr' };

export interface VrWorldPanelsProps {
  onSendQuickChat: (msg: string) => void;
  onStandUp: () => void;
}

const RPM_STEP = 15;
const PANEL_DISTANCE_METERS = 2.0;
const DOCK_DISTANCE_METERS = 1.85;
const DOCK_OFFSET_Y = -0.62;
const DOCK_PITCH_FREEZE_RAD = -0.15;
const DOCK_QUICK_CHAT_FREEZE_RAD = 0.05;

export function parseVrGazeTarget(targetId: string): VrGazeAction | null {
  if (typeof targetId !== 'string') {
    return null;
  }
  const trimmed = targetId.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.startsWith('Waypoint_')) {
    return { type: 'waypoint', id: trimmed };
  }

  if (trimmed.startsWith('Seat_')) {
    return { type: 'seat', id: trimmed };
  }

  if (trimmed === 'VrBtn_Stand') {
    return { type: 'stand' };
  }

  if (trimmed === HERO_NODE_NAMES.collider) {
    return { type: 'hero' };
  }

  if (trimmed === 'VrBtn_RpmPlus') {
    return { type: 'rpm_delta', delta: RPM_STEP };
  }

  if (trimmed === 'VrBtn_RpmMinus') {
    return { type: 'rpm_delta', delta: -RPM_STEP };
  }

  if (trimmed === 'VrBtn_RpmToggle') {
    return { type: 'rpm_toggle' };
  }

  if (trimmed === 'VrBtn_QuickChatToggle') {
    return { type: 'quick_chat_toggle' };
  }

  if (trimmed === 'VrBtn_ClosePanel') {
    return { type: 'close_panel' };
  }

  if (trimmed === 'VrBtn_ExitVr') {
    return { type: 'exit_vr' };
  }

  if (trimmed.startsWith('VrBtn_QuickChat_')) {
    const rawIdx = trimmed.slice('VrBtn_QuickChat_'.length);
    if (!/^\d+$/.test(rawIdx)) {
      return null;
    }
    const index = Number.parseInt(rawIdx, 10);
    if (index >= 0 && index < VR_QUICK_CHAT_PRESETS.length) {
      return { type: 'quick_chat', message: VR_QUICK_CHAT_PRESETS[index] };
    }
    return null;
  }

  if (trimmed.startsWith('Slot_Poster:')) {
    const boothId = trimmed.slice('Slot_Poster:'.length).trim();
    return boothId ? { type: 'poster', boothId } : null;
  }

  if (trimmed.startsWith('Slot_Poster_')) {
    const suffix = trimmed.slice('Slot_Poster_'.length).trim();
    return suffix ? { type: 'poster', boothId: suffix } : null;
  }

  if (trimmed.startsWith('Slot_Model:')) {
    const boothId = trimmed.slice('Slot_Model:'.length).trim();
    return boothId ? { type: 'model', boothId } : null;
  }

  if (trimmed.startsWith('Slot_Model_')) {
    const suffix = trimmed.slice('Slot_Model_'.length).trim();
    return suffix ? { type: 'model', boothId: suffix } : null;
  }

  return null;
}

interface VrGazeButtonProps {
  targetId: string;
  label: string;
  position: [number, number, number];
  width?: number;
  height?: number;
  color?: string;
  textColor?: string;
  fontSize?: number;
  onPress?: () => void;
}

function VrGazeButton3D({
  targetId,
  label,
  position,
  width = 0.48,
  height = 0.16,
  color = '#0f172a',
  textColor = '#e2e8f0',
  fontSize = 0.055,
  onPress,
}: VrGazeButtonProps): React.JSX.Element {
  return (
    <group
      name={targetId}
      position={position}
      userData={{ gazeTargetId: targetId }}
      onClick={
        onPress
          ? (event) => {
              event.stopPropagation();
              onPress();
            }
          : undefined
      }
    >
      <mesh name={targetId} userData={{ gazeTargetId: targetId }}>
        <boxGeometry args={[width, height, 0.03]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <Suspense fallback={null}>
        <Text
          position={[0, 0, 0.022]}
          fontSize={fontSize}
          color={textColor}
          anchorX="center"
          anchorY="middle"
          maxWidth={width - 0.05}
          textAlign="center"
        >
          {label}
        </Text>
      </Suspense>
    </group>
  );
}

function computeAnchoredPose(
  camera: THREE.Camera,
  distance: number,
  offsetY: number
): { position: [number, number, number]; yaw: number } {
  const euler = new THREE.Euler(0, 0, 0, 'YXZ').setFromQuaternion(
    camera.quaternion,
    'YXZ'
  );
  const yaw = Number.isFinite(euler.y) ? euler.y : 0;
  const forwardX = -Math.sin(yaw);
  const forwardZ = -Math.cos(yaw);
  return {
    position: [
      camera.position.x + forwardX * distance,
      camera.position.y + offsetY,
      camera.position.z + forwardZ * distance,
    ],
    yaw,
  };
}

function VrPosterPanel3D({ booth }: { booth: BoothWithCategory }): React.JSX.Element {
  const { camera } = useThree();
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const anchor = useMemo(
    () => computeAnchoredPose(camera, PANEL_DISTANCE_METERS, 0),
    // Anchor once on open so user can aim Gaze Reticle at off-center Close button
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [booth.id]
  );

  useEffect(() => {
    if (!booth.poster_url || typeof window === 'undefined') {
      return;
    }

    let cancelled = false;
    let loadedTex: THREE.Texture | null = null;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');

    loader.load(
      booth.poster_url,
      (tex) => {
        if (cancelled) {
          disposeTexture(tex);
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        loadedTex = tex;
        setTexture(tex);
      },
      undefined,
      () => {
        if (!cancelled) {
          setTexture(null);
        }
      }
    );

    return () => {
      cancelled = true;
      disposeTexture(loadedTex);
      setTexture(null);
    };
  }, [booth.poster_url]);

  return (
    <group
      name="Vr_Poster_Panel"
      position={anchor.position}
      rotation={[0, anchor.yaw, 0]}
    >
      {/* Opaque backing board blocks gaze-through to background gallery */}
      <mesh position={[0, 0, -0.02]}>
        <boxGeometry args={[2.25, 1.55, 0.03]} />
        <meshBasicMaterial color="#0b1120" />
      </mesh>

      {/* Full-resolution Poster Plane */}
      <mesh position={[-0.48, 0.04, 0.01]}>
        <planeGeometry args={[1.05, 1.32]} />
        {texture ? (
          <meshBasicMaterial key={`poster-${texture.uuid}`} map={texture} />
        ) : (
          <meshBasicMaterial key="poster-placeholder" color="#1e293b" />
        )}
      </mesh>

      {/* Title & Description */}
      <Suspense fallback={null}>
        <Text
          position={[0.56, 0.48, 0.02]}
          fontSize={0.085}
          color={THEME_HEX.canvas}
          anchorX="center"
          anchorY="top"
          maxWidth={0.92}
          textAlign="center"
        >
          {booth.title}
        </Text>
        {booth.category?.name && (
          <Text
            position={[0.56, 0.34, 0.02]}
            fontSize={0.045}
            color={THEME_HEX.accent}
            anchorX="center"
            anchorY="top"
            maxWidth={0.9}
          >
            {booth.category.name}
          </Text>
        )}
        <Text
          position={[0.56, 0.18, 0.02]}
          fontSize={0.052}
          color={THEME_HEX.muted}
          anchorX="center"
          anchorY="top"
          maxWidth={0.9}
          textAlign="left"
        >
          {booth.description || 'Tidak ada deskripsi tambahan.'}
        </Text>
      </Suspense>

      <VrGazeButton3D
        targetId="VrBtn_ClosePanel"
        label="Tutup Poster"
        position={[0.56, -0.52, 0.03]}
        width={0.58}
        height={0.18}
        color={THEME_HEX.accent}
        textColor={THEME_HEX.ink}
      />
    </group>
  );
}

function VrInspectModelStage({
  modelUrl,
  interactionType,
  spinAxis,
  rpm,
  defaultRpm,
  isPlaying,
}: {
  modelUrl: string;
  interactionType: InteractionType;
  spinAxis: SpinAxis | null;
  rpm: number;
  defaultRpm: number;
  isPlaying: boolean;
}): React.JSX.Element | null {
  const gltf = useGLTF(modelUrl);
  const pivotRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const [normalizedModel, setNormalizedModel] = useState<THREE.Object3D | null>(
    null
  );

  useLayoutEffect(() => {
    const instance = cloneObjectWithOwnedResources(gltf.scene);
    try {
      const normalized = normalizeGlbToPedestal(instance, 0.65, 0);
      instance.position.y -= normalized.boundingSize.y / 2;
      instance.updateMatrixWorld(true);
    } catch (error) {
      disposeObject3D(instance);
      throw error;
    }

    if (pivotRef.current) {
      pivotRef.current.rotation.set(0, 0, 0);
    }
    setNormalizedModel(instance);

    let mixer: THREE.AnimationMixer | null = null;
    if (interactionType === 'animation_clip' && gltf.animations.length > 0) {
      mixer = new THREE.AnimationMixer(instance);
      for (const clip of gltf.animations) {
        mixer.clipAction(clip).play();
      }
      mixerRef.current = mixer;
    }

    return () => {
      if (mixer) {
        mixer.stopAllAction();
        mixer.uncacheRoot(instance);
      }
      mixerRef.current = null;
      disposeObject3D(instance);
      setNormalizedModel(null);
    };
  }, [gltf.scene, gltf.animations, interactionType]);

  useFrame((_, rawDelta) => {
    const dt = clampFrameDelta(rawDelta);

    if (interactionType === 'axis_spin' && pivotRef.current) {
      const step = computeRotationStep(rpm, dt, isPlaying);
      if (step !== 0) {
        const axis: SpinAxis = spinAxis ?? 'y';
        pivotRef.current.rotation[axis] += step;
      }
      return;
    }

    if (interactionType === 'animation_clip' && mixerRef.current) {
      const scale = computeClipTimeScale(rpm, defaultRpm, isPlaying);
      mixerRef.current.timeScale = scale;
      if (scale !== 0) {
        mixerRef.current.update(dt);
      }
    }
  });

  if (!normalizedModel) {
    return null;
  }

  return (
    <group ref={pivotRef} name="Vr_Inspect3D_Pivot" position={[0, 0.24, 0.28]}>
      <primitive object={normalizedModel} />
    </group>
  );
}

function VrInspectRpmPanel3D({ booth }: { booth: BoothWithCategory }): React.JSX.Element {
  const { camera } = useThree();
  const vrInspectRpm = useVrStore((s) => s.vrInspectRpm);
  const vrInspectPlaying = useVrStore((s) => s.vrInspectPlaying);

  const anchor = useMemo(
    () => computeAnchoredPose(camera, PANEL_DISTANCE_METERS, 0),
    // Anchor once on open so user can gaze at RPM -15 / Play / RPM +15 / Tutup
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [booth.id]
  );

  const supportsRotation = booth.interaction_type !== 'static';

  return (
    <group
      name="Vr_Inspect_Rpm_Panel"
      position={anchor.position}
      rotation={[0, anchor.yaw, 0]}
    >
      {/* Opaque backing board */}
      <mesh position={[0, -0.05, -0.04]}>
        <boxGeometry args={[2.1, 1.55, 0.03]} />
        <meshBasicMaterial color="#0b1120" />
      </mesh>

      <Suspense fallback={null}>
        <Text
          position={[0, 0.62, 0.01]}
          fontSize={0.08}
          color="#f8fafc"
          anchorX="center"
          anchorY="middle"
          maxWidth={1.85}
          textAlign="center"
        >
          {booth.title}
        </Text>
      </Suspense>

      {/* Normalized 3D preview model with GPU dispose on close */}
      <BoothErrorBoundary boothTitle={booth.title} baseY={0.2}>
        <Suspense fallback={null}>
          <VrInspectModelStage
            modelUrl={booth.model_url}
            interactionType={booth.interaction_type}
            spinAxis={booth.spin_axis}
            rpm={vrInspectRpm}
            defaultRpm={booth.default_rpm}
            isPlaying={vrInspectPlaying}
          />
        </Suspense>
      </BoothErrorBoundary>

      {/* RPM Readout */}
      <Suspense fallback={null}>
        <Text
          position={[0, -0.22, 0.02]}
          fontSize={0.075}
          color="#38bdf8"
          anchorX="center"
          anchorY="middle"
        >
          {supportsRotation
            ? `${vrInspectRpm} RPM (${vrInspectPlaying ? 'Berputar' : 'Jeda'})`
            : 'Objek Statis'}
        </Text>
      </Suspense>

      {/* 3D Gaze Controls */}
      {supportsRotation && (
        <>
          <VrGazeButton3D
            targetId="VrBtn_RpmMinus"
            label="RPM -15"
            position={[-0.62, -0.44, 0.03]}
            width={0.5}
            height={0.18}
            color="#1e293b"
            textColor="#e2e8f0"
          />
          <VrGazeButton3D
            targetId="VrBtn_RpmToggle"
            label={vrInspectPlaying ? 'Pause' : 'Play'}
            position={[0, -0.44, 0.03]}
            width={0.52}
            height={0.18}
            color="#0284c7"
            textColor="#ffffff"
          />
          <VrGazeButton3D
            targetId="VrBtn_RpmPlus"
            label="RPM +15"
            position={[0.62, -0.44, 0.03]}
            width={0.5}
            height={0.18}
            color="#1e293b"
            textColor="#e2e8f0"
          />
        </>
      )}

      <VrGazeButton3D
        targetId="VrBtn_ClosePanel"
        label="Tutup"
        position={[0, -0.68, 0.03]}
        width={0.54}
        height={0.16}
        color="#334155"
        textColor="#f8fafc"
      />
    </group>
  );
}

function VrLowerDock3D({
  onSendQuickChat,
  onStandUp,
}: VrWorldPanelsProps): React.JSX.Element {
  const vrQuickChatOpen = useVrStore((s) => s.vrQuickChatOpen);
  const isSitting = useMultiplayerStore(
    (s) => s.localPlayer?.state === 'sitting'
  );

  const dockRef = useRef<THREE.Group>(null);
  const lockedYawRef = useRef<number | null>(null);
  const scratchEuler = useMemo(() => new THREE.Euler(0, 0, 0, 'YXZ'), []);

  // Follow camera yaw while looking ahead; freeze yaw when looking down at the dock
  // so Gaze Reticle can steadily target Quick Chat / Berdiri / Keluar VR buttons.
  useFrame(({ camera }) => {
    const dock = dockRef.current;
    if (!dock || !dock.position || !dock.rotation) {
      return;
    }

    scratchEuler.setFromQuaternion(camera.quaternion, 'YXZ');
    const freezeThreshold = useVrStore.getState().vrQuickChatOpen
      ? DOCK_QUICK_CHAT_FREEZE_RAD
      : DOCK_PITCH_FREEZE_RAD;
    if (lockedYawRef.current === null || scratchEuler.x > freezeThreshold) {
      lockedYawRef.current = scratchEuler.y;
    }

    const yaw = lockedYawRef.current;
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);

    dock.position.set(
      camera.position.x + forwardX * DOCK_DISTANCE_METERS,
      camera.position.y + DOCK_OFFSET_Y,
      camera.position.z + forwardZ * DOCK_DISTANCE_METERS
    );
    dock.rotation.set(-0.28, yaw, 0, 'YXZ');
  });

  return (
    <group ref={dockRef} name="Vr_Lower_Dock">
      {/* Quick Chat Preset Palette above the dock bar when toggled open */}
      {vrQuickChatOpen && (
        <group name="Vr_QuickChat_Palette" position={[0, 0.28, 0]}>
          {VR_QUICK_CHAT_PRESETS.map((msg, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const x = col === 0 ? -0.44 : 0.44;
            const y = row === 0 ? 0.12 : -0.08;
            return (
              <VrGazeButton3D
                key={msg}
                targetId={`VrBtn_QuickChat_${idx}`}
                label={msg}
                position={[x, y, 0.02]}
                width={0.82}
                height={0.16}
                color="#0f172a"
                textColor="#38bdf8"
                fontSize={0.048}
                onPress={() => onSendQuickChat(msg)}
              />
            );
          })}
        </group>
      )}

      {/* Primary lower bar */}
      <VrGazeButton3D
        targetId="VrBtn_QuickChatToggle"
        label={vrQuickChatOpen ? 'Tutup Chat' : 'Quick Chat'}
        position={[-0.5, 0, 0]}
        width={0.46}
        height={0.16}
        color="#0369a1"
        textColor="#ffffff"
      />

      {isSitting && (
        <VrGazeButton3D
          targetId="VrBtn_Stand"
          label="Berdiri"
          position={[0, 0, 0]}
          width={0.44}
          height={0.16}
          color="#d97706"
          textColor="#ffffff"
          onPress={onStandUp}
        />
      )}

      <VrGazeButton3D
        targetId="VrBtn_ExitVr"
        label="Keluar VR"
        position={[0.5, 0, 0]}
        width={0.46}
        height={0.16}
        color="#475569"
        textColor="#f8fafc"
      />
    </group>
  );
}

/**
 * raycastIgnore is the contract tag; ignoreGaze is what gazeEngine reads. Both are set
 * so the panel is skipped by gaze whichever one a reader checks.
 */
export const VR_NOTICE_PANEL_USER_DATA = {
  raycastIgnore: true,
  ignoreGaze: true,
} as const;
export const NOTICE_PANEL_Y_OFFSET_M = 0.35;
const NOTICE_PANEL_WIDTH_M = 1.6;
const NOTICE_PANEL_HEIGHT_M = 0.32;
const scratchNoticeForward = new THREE.Vector3();
const noRaycast = () => {};

/**
 * Seat toasts in VR. NoticeToast (DOM) owns the 3 s timer and clearNotice; this panel
 * only reads the store and follows the camera, so it never outlives the notice.
 */
export function VrNoticePanel(): React.JSX.Element | null {
  const mode = useVrStore((s) => s.mode);
  const notice = useNoticeStore((s) => s.notice);
  const groupRef = useRef<THREE.Group>(null);

  useFrame(({ camera }) => {
    const group = groupRef.current;
    if (!group) return;
    camera.getWorldDirection(scratchNoticeForward);
    scratchNoticeForward.y = 0;
    if (scratchNoticeForward.lengthSq() < 1e-8) return;
    scratchNoticeForward.normalize();
    group.position.set(
      camera.position.x + scratchNoticeForward.x * PANEL_DISTANCE_METERS,
      camera.position.y + NOTICE_PANEL_Y_OFFSET_M,
      camera.position.z + scratchNoticeForward.z * PANEL_DISTANCE_METERS
    );
    // The panel's front faces +Z, so turn it to face back toward the camera.
    group.rotation.set(
      0,
      Math.atan2(-scratchNoticeForward.x, -scratchNoticeForward.z),
      0
    );
  });

  if (mode !== 'vr' || !notice) {
    return null;
  }

  return (
    <group
      ref={groupRef}
      name="VrNotice_Panel"
      userData={{ ...VR_NOTICE_PANEL_USER_DATA }}
    >
      <mesh raycast={noRaycast}>
        <planeGeometry args={[NOTICE_PANEL_WIDTH_M, NOTICE_PANEL_HEIGHT_M]} />
        <meshBasicMaterial
          color="#1f1b16"
          transparent
          opacity={0.85}
          depthWrite={false}
        />
      </mesh>
      <Text
        position={[0, 0, 0.001]}
        fontSize={0.07}
        maxWidth={NOTICE_PANEL_WIDTH_M - 0.2}
        color="#f5efe6"
        anchorX="center"
        anchorY="middle"
      >
        {notice.text}
      </Text>
    </group>
  );
}

export function VrWorldPanels({
  onSendQuickChat,
  onStandUp,
}: VrWorldPanelsProps): React.JSX.Element | null {
  const mode = useVrStore((s) => s.mode);
  const vrPosterBoothId = useVrStore((s) => s.vrPosterBoothId);
  const vrInspectBoothId = useVrStore((s) => s.vrInspectBoothId);
  const booths = useExhibitionStore((s) => s.booths);

  if (mode !== 'vr') {
    return null;
  }

  const posterBooth = vrPosterBoothId
    ? booths.find((b) => b.id === vrPosterBoothId) ?? null
    : null;
  const inspectBooth = vrInspectBoothId
    ? booths.find((b) => b.id === vrInspectBoothId) ?? null
    : null;

  return (
    <group name="Vr_World_Panels_Root">
      {posterBooth && <VrPosterPanel3D booth={posterBooth} />}
      {inspectBooth && <VrInspectRpmPanel3D booth={inspectBooth} />}
      {!posterBooth && !inspectBooth && (
        <VrLowerDock3D
          onSendQuickChat={onSendQuickChat}
          onStandUp={onStandUp}
        />
      )}
      <VrNoticePanel />
    </group>
  );
}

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
import { Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import {
  SITTING_EYE_HEIGHT,
  STANDING_EYE_HEIGHT,
} from '@/lib/constants/exhibition';
import {
  AVATAR_PRESETS,
  DEFAULT_AVATAR_PRESET_ID,
  resolveAvatarPreset,
  type AvatarHeadShape,
  type AvatarPresetId,
} from '@/lib/multiplayer/avatarPresets';
import {
  isAvatarWithinProximity,
  type AvatarState,
} from '@/lib/multiplayer/protocol';
import { clampFrameDelta } from '@/lib/three/rpm';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { ChatBubble3D } from './ChatBubble3D';

export interface AvatarTransform {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface AvatarPostureOffsets {
  bodyY: number;
  legSwingRad: number;
  seatedKneeBendRad: number;
}

export interface RemoteAvatarsLayerProps {
  cameraSegment: number;
  segmentCount: number;
}

interface SharedAvatarResources {
  headGeos: Record<AvatarHeadShape, THREE.BufferGeometry>;
  torsoGeo: THREE.CapsuleGeometry;
  armGeo: THREE.BoxGeometry;
  legGeo: THREE.BoxGeometry;
  skinMat: THREE.MeshStandardMaterial;
  limbMat: THREE.MeshStandardMaterial;
  bodyMats: Record<AvatarPresetId, THREE.MeshStandardMaterial>;
  accentMats: Record<AvatarPresetId, THREE.MeshStandardMaterial>;
}

const AVATAR_LERP_SPEED = 10;
const WALK_SWING_FREQ = 8;
const WALK_SWING_AMPLITUDE = 0.52;
const WALK_BOB_AMPLITUDE = 0.035;
const SITTING_BODY_DROP = SITTING_EYE_HEIGHT - STANDING_EYE_HEIGHT; // -0.45m
const SITTING_KNEE_BEND_RAD = 1.35;
const TWO_PI = Math.PI * 2;

export const AVATAR_PRESET_COLORS: Record<AvatarPresetId, string> = {
  'cyan-explorer': AVATAR_PRESETS[0].bodyColor,
  'amber-curator': AVATAR_PRESETS[1].bodyColor,
  'violet-maker': AVATAR_PRESETS[2].bodyColor,
};

function shortestAngleDelta(currentYaw: number, targetYaw: number): number {
  const raw = (targetYaw - currentYaw + Math.PI) % TWO_PI;
  const wrapped = raw < 0 ? raw + TWO_PI : raw;
  return wrapped - Math.PI;
}

function stepAvatarTransformInPlace(
  current: AvatarTransform,
  target: AvatarTransform,
  deltaSeconds: number
): void {
  const dt = clampFrameDelta(deltaSeconds);
  const alpha = 1 - Math.exp(-AVATAR_LERP_SPEED * dt);

  current.x += (target.x - current.x) * alpha;
  current.y += (target.y - current.y) * alpha;
  current.z += (target.z - current.z) * alpha;
  current.yaw += shortestAngleDelta(current.yaw, target.yaw) * alpha;
}

export function stepAvatarTransform(
  current: AvatarTransform,
  target: AvatarTransform,
  deltaSeconds: number
): AvatarTransform {
  const next: AvatarTransform = {
    x: current.x,
    y: current.y,
    z: current.z,
    yaw: current.yaw,
  };
  stepAvatarTransformInPlace(next, target, deltaSeconds);
  return next;
}

function computePostureInto(
  out: AvatarPostureOffsets,
  state: AvatarState,
  elapsedTime: number
): void {
  if (state === 'sitting') {
    out.bodyY = SITTING_BODY_DROP;
    out.legSwingRad = 0;
    out.seatedKneeBendRad = SITTING_KNEE_BEND_RAD;
    return;
  }

  if (state === 'walking') {
    const phase = Number.isFinite(elapsedTime) ? elapsedTime * WALK_SWING_FREQ : 0;
    out.bodyY = Math.abs(Math.sin(phase)) * WALK_BOB_AMPLITUDE;
    out.legSwingRad = Math.sin(phase) * WALK_SWING_AMPLITUDE;
    out.seatedKneeBendRad = 0;
    return;
  }

  out.bodyY = 0;
  out.legSwingRad = 0;
  out.seatedKneeBendRad = 0;
}

export function getAvatarPostureOffsets(
  state: AvatarState,
  elapsedTime: number
): AvatarPostureOffsets {
  const result: AvatarPostureOffsets = {
    bodyY: 0,
    legSwingRad: 0,
    seatedKneeBendRad: 0,
  };
  computePostureInto(result, state, elapsedTime);
  return result;
}

function createSharedAvatarResources(): SharedAvatarResources {
  const bodyMats = {} as Record<AvatarPresetId, THREE.MeshStandardMaterial>;
  const accentMats = {} as Record<AvatarPresetId, THREE.MeshStandardMaterial>;

  for (const preset of AVATAR_PRESETS) {
    bodyMats[preset.id] = new THREE.MeshStandardMaterial({
      color: preset.bodyColor,
      roughness: 0.55,
      metalness: 0.1,
    });
    accentMats[preset.id] = new THREE.MeshStandardMaterial({
      color: preset.accentColor,
      roughness: 0.45,
      metalness: 0.18,
    });
  }

  return {
    headGeos: {
      sphere: new THREE.SphereGeometry(0.18, 12, 10),
      octahedron: new THREE.OctahedronGeometry(0.2, 0),
      box: new THREE.BoxGeometry(0.32, 0.32, 0.32),
    },
    torsoGeo: new THREE.CapsuleGeometry(0.18, 0.42, 4, 8),
    armGeo: new THREE.BoxGeometry(0.11, 0.48, 0.11),
    legGeo: new THREE.BoxGeometry(0.14, 0.62, 0.14),
    skinMat: new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.6,
      metalness: 0.05,
    }),
    limbMat: new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.75,
      metalness: 0.05,
    }),
    bodyMats,
    accentMats,
  };
}

function disposeSharedAvatarResources(res: SharedAvatarResources): void {
  for (const geo of Object.values(res.headGeos)) {
    geo.dispose();
  }
  res.torsoGeo.dispose();
  res.armGeo.dispose();
  res.legGeo.dispose();
  res.skinMat.dispose();
  res.limbMat.dispose();
  for (const mat of Object.values(res.bodyMats)) {
    mat.dispose();
  }
  for (const mat of Object.values(res.accentMats)) {
    mat.dispose();
  }
}

interface LowPolyAvatarItemProps {
  playerId: string;
  resources: SharedAvatarResources;
}

function LowPolyAvatarItem({
  playerId,
  resources,
}: LowPolyAvatarItemProps): React.JSX.Element {
  const nickname = useMultiplayerStore(
    (s) => s.remotePlayers[playerId]?.pose.nickname ?? 'Tamu'
  );
  const avatarPreset = useMultiplayerStore(
    (s) => s.remotePlayers[playerId]?.pose.avatarPreset ?? DEFAULT_AVATAR_PRESET_ID
  );
  const activeBubble = useMultiplayerStore(
    (s) => s.remotePlayers[playerId]?.activeBubble ?? null
  );
  const clearExpiredBubble = useMultiplayerStore((s) => s.clearExpiredBubble);

  const initialPose = useMultiplayerStore.getState().remotePlayers[playerId]?.pose;

  const rootRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const nameplateRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);

  const currentTransformRef = useRef<AvatarTransform>({
    x: initialPose?.x ?? 0,
    y: initialPose?.y ?? STANDING_EYE_HEIGHT,
    z: initialPose?.z ?? 4,
    yaw: initialPose?.yaw ?? 0,
  });

  const postureScratchRef = useRef<AvatarPostureOffsets>({
    bodyY: 0,
    legSwingRad: 0,
    seatedKneeBendRad: 0,
  });

  const elapsedRef = useRef(0);

  const presetSpec = resolveAvatarPreset(avatarPreset);
  const headGeo = resources.headGeos[presetSpec.headShape];
  const torsoMat = resources.bodyMats[presetSpec.id];
  const armMat = resources.accentMats[presetSpec.id];

  // Initialize root transform once on mount so useFrame exclusively owns lerp without
  // re-render prop snaps when bubbles appear or expire.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) {
      return;
    }
    const init = currentTransformRef.current;
    if (root.position && typeof root.position.set === 'function') {
      root.position.set(init.x, 0, init.z);
    }
    if (root.rotation && typeof root.rotation.set === 'function') {
      root.rotation.set(0, init.yaw, 0);
    }
  }, []);

  useFrame((state, rawDelta) => {
    const allPlayers = useMultiplayerStore.getState().remotePlayers;
    const record = Object.hasOwn(allPlayers, playerId)
      ? allPlayers[playerId]
      : undefined;
    if (!record || !rootRef.current) {
      return;
    }

    const dt = clampFrameDelta(rawDelta);
    elapsedRef.current += dt;

    const current = currentTransformRef.current;
    stepAvatarTransformInPlace(current, record.pose, dt);

    rootRef.current.position.set(current.x, 0, current.z);
    rootRef.current.rotation.set(0, current.yaw, 0);

    const posture = postureScratchRef.current;
    computePostureInto(posture, record.pose.state, elapsedRef.current);

    if (bodyRef.current) {
      bodyRef.current.position.y = posture.bodyY;
    }

    if (nameplateRef.current) {
      nameplateRef.current.lookAt(state.camera.position);
    }

    if (leftArmRef.current && rightArmRef.current) {
      const armSwing = posture.legSwingRad * 0.7;
      leftArmRef.current.rotation.x = -armSwing;
      rightArmRef.current.rotation.x = armSwing;
    }

    if (leftLegRef.current && rightLegRef.current) {
      if (posture.seatedKneeBendRad > 0) {
        // Positive X rotation moves hanging legs (0, -L, 0) forward along -Z
        leftLegRef.current.rotation.x = posture.seatedKneeBendRad;
        rightLegRef.current.rotation.x = posture.seatedKneeBendRad;
      } else {
        leftLegRef.current.rotation.x = posture.legSwingRad;
        rightLegRef.current.rotation.x = -posture.legSwingRad;
      }
    }
  });

  return (
    <group ref={rootRef} name={`Avatar_${playerId}`}>
      <group ref={bodyRef} name={`AvatarBody_${playerId}`}>
        {/* Head (shape matches selected preset: sphere | octahedron | box) */}
        <mesh
          geometry={headGeo}
          material={resources.skinMat}
          position={[0, 1.56, 0]}
          dispose={null}
        />

        {/* Torso */}
        <mesh
          geometry={resources.torsoGeo}
          material={torsoMat}
          position={[0, 1.05, 0]}
          dispose={null}
        />

        {/* Left Arm */}
        <group ref={leftArmRef} position={[-0.27, 1.24, 0]}>
          <mesh
            geometry={resources.armGeo}
            material={armMat}
            position={[0, -0.2, 0]}
            dispose={null}
          />
        </group>

        {/* Right Arm */}
        <group ref={rightArmRef} position={[0.27, 1.24, 0]}>
          <mesh
            geometry={resources.armGeo}
            material={armMat}
            position={[0, -0.2, 0]}
            dispose={null}
          />
        </group>

        {/* Left Leg */}
        <group
          ref={leftLegRef}
          name={`Avatar_LeftLeg_${playerId}`}
          position={[-0.1, 0.68, 0]}
        >
          <mesh
            geometry={resources.legGeo}
            material={resources.limbMat}
            position={[0, -0.31, 0]}
            dispose={null}
          />
        </group>

        {/* Right Leg */}
        <group
          ref={rightLegRef}
          name={`Avatar_RightLeg_${playerId}`}
          position={[0.1, 0.68, 0]}
        >
          <mesh
            geometry={resources.legGeo}
            material={resources.limbMat}
            position={[0, -0.31, 0]}
            dispose={null}
          />
        </group>

        {/* Nameplate */}
        <group ref={nameplateRef} position={[0, 1.92, 0]}>
          <Suspense fallback={null}>
            <Text
              fontSize={0.14}
              color="#f8fafc"
              anchorX="center"
              anchorY="middle"
              outlineWidth={0.015}
              outlineColor="#0f172a"
            >
              {nickname}
            </Text>
          </Suspense>
        </group>

        {/* 3D Billboard Bubble Chat (CanvasTexture + auto-dispose) */}
        <group name={`Avatar_Bubble_Slot_${playerId}`} position={[0, 2.25, 0]}>
          <ChatBubble3D
            senderName={nickname}
            bubble={activeBubble}
            onExpired={() => clearExpiredBubble(playerId, activeBubble?.id)}
          />
        </group>
      </group>
    </group>
  );
}

export function RemoteAvatarsLayer({
  cameraSegment,
  segmentCount,
}: RemoteAvatarsLayerProps): React.JSX.Element {
  const remotePlayerIds = useMultiplayerStore((s) => s.remotePlayerIds);
  const remoteSegmentBuckets = useMultiplayerStore(
    (s) => s.remoteSegmentBuckets
  );

  const [resources, setResources] = useState<SharedAvatarResources | null>(
    null
  );

  // Create and dispose shared avatar geometries/materials inside useEffect
  // so React.StrictMode simulated remount creates fresh live GPU resources cleanly.
  useEffect(() => {
    const created = createSharedAvatarResources();
    setResources(created);

    return () => {
      disposeSharedAvatarResources(created);
    };
  }, []);

  const visibleIds = useMemo(() => {
    const allPlayers = useMultiplayerStore.getState().remotePlayers;
    return remotePlayerIds.filter((id) => {
      const record = allPlayers[id];
      if (!record) {
        return false;
      }
      return isAvatarWithinProximity(
        record.pose.z,
        cameraSegment,
        segmentCount
      );
    });
    // remoteSegmentBuckets triggers recompute only when a player crosses a 12m segment boundary
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remotePlayerIds, remoteSegmentBuckets, cameraSegment, segmentCount]);

  if (!resources) {
    return <group name="Remote_Avatars_Layer" />;
  }

  return (
    <group name="Remote_Avatars_Layer">
      {visibleIds.map((playerId) => (
        <LowPolyAvatarItem
          key={playerId}
          playerId={playerId}
          resources={resources}
        />
      ))}
    </group>
  );
}

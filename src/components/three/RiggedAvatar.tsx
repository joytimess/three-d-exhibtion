'use client';

import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Text, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { THEME_HEX } from '@/lib/constants/theme';
import {
  AVATAR_CROSSFADE_S,
  avatarRootY,
  clipForState,
  stepAvatarTransformInPlace,
  type AvatarClipName,
  type AvatarTransform,
} from '@/lib/multiplayer/avatarMotion';
import { resolveAvatarPreset } from '@/lib/multiplayer/avatarPresets';
import {
  isAvatarWithinProximity,
  type AvatarState,
} from '@/lib/multiplayer/protocol';
import { clampFrameDelta } from '@/lib/three/rpm';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { ChatBubble3D } from './ChatBubble3D';

export interface RemoteAvatarsLayerProps {
  cameraSegment: number;
  segmentCount: number;
}

export interface AvatarRigHandle {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  play: (state: AvatarState) => void;
  dispose: () => void;
}

const warnedMissingIdleUrls = new Set<string>();

export function createAvatarRig(
  scene: THREE.Object3D,
  clips: THREE.AnimationClip[],
  warnKey?: string
): AvatarRigHandle {
  const root = SkeletonUtils.clone(scene);
  const mixer = new THREE.AnimationMixer(root);

  const actions = new Map<AvatarClipName, THREE.AnimationAction>();
  for (const name of ['Idle', 'Walk', 'Sitting'] as const) {
    const clip = clips.find((c) => c.name === name);
    if (clip) {
      actions.set(name, mixer.clipAction(clip, root));
    }
  }

  let currentAction: THREE.AnimationAction | null = null;
  let currentClipName: AvatarClipName | null = null;

  const idleAction = actions.get('Idle') ?? null;
  if (idleAction) {
    idleAction.reset().play();
    currentAction = idleAction;
    currentClipName = 'Idle';
  } else if (warnKey && !warnedMissingIdleUrls.has(warnKey)) {
    warnedMissingIdleUrls.add(warnKey);
    console.warn(`RiggedAvatar: clip "Idle" tidak ditemukan pada ${warnKey}`);
  }

  function play(state: AvatarState) {
    const desiredName = clipForState(state);
    const nextAction = actions.get(desiredName) ?? idleAction;
    if (!nextAction) return;
    if (nextAction === currentAction && currentClipName === desiredName) {
      return;
    }

    if (currentAction && currentAction !== nextAction) {
      currentAction.fadeOut(AVATAR_CROSSFADE_S);
    }

    nextAction
      .reset()
      .setEffectiveTimeScale(1)
      .setEffectiveWeight(1)
      .fadeIn(AVATAR_CROSSFADE_S)
      .play();

    currentAction = nextAction;
    currentClipName = desiredName;
  }

  function dispose() {
    mixer.stopAllAction();
    mixer.uncacheRoot(root);
  }

  return { root, mixer, play, dispose };
}

interface RiggedAvatarProps {
  playerId: string;
}

function RiggedAvatarInner({ playerId }: RiggedAvatarProps): React.JSX.Element | null {
  const groupRef = useRef<THREE.Group>(null);
  const initialPlayer = useMultiplayerStore.getState().remotePlayers[playerId];
  const preset = resolveAvatarPreset(initialPlayer?.pose.avatarPreset);
  const { scene, animations } = useGLTF(preset.modelUrl);

  const rig = useMemo(
    () => createAvatarRig(scene, animations, preset.modelUrl),
    [scene, animations, preset.modelUrl]
  );

  useEffect(() => {
    return () => {
      rig.dispose();
    };
  }, [rig]);

  const currentTransformRef = useRef<AvatarTransform>({
    x: initialPlayer?.pose.x ?? 0,
    y: initialPlayer?.pose.y ?? 1.6,
    z: initialPlayer?.pose.z ?? 0,
    yaw: initialPlayer?.pose.yaw ?? 0,
  });
  const targetTransformRef = useRef<AvatarTransform>({
    ...currentTransformRef.current,
  });
  const lastStateRef = useRef<AvatarState>(initialPlayer?.pose.state ?? 'idle');

  const nickname = useMultiplayerStore(
    (s) => s.remotePlayers[playerId]?.pose.nickname ?? 'Tamu'
  );
  const activeBubble = useMultiplayerStore(
    (s) => s.remotePlayers[playerId]?.activeBubble ?? null
  );

  useFrame((_, rawDelta) => {
    const player = useMultiplayerStore.getState().remotePlayers[playerId];
    const group = groupRef.current;
    if (!player || !group) return;

    const dt = clampFrameDelta(rawDelta);
    const target = targetTransformRef.current;
    target.x = player.pose.x;
    target.y = player.pose.y;
    target.z = player.pose.z;
    target.yaw = player.pose.yaw;

    const curr = currentTransformRef.current;
    stepAvatarTransformInPlace(curr, target, dt);

    group.position.set(curr.x, avatarRootY(player.pose.state), curr.z);
    group.rotation.y = curr.yaw + Math.PI;

    if (player.pose.state !== lastStateRef.current) {
      lastStateRef.current = player.pose.state;
      rig.play(player.pose.state);
    }

    rig.mixer.update(dt);
  });

  useLayoutEffect(() => {
    const group = groupRef.current;
    if (!group || !group.position || !group.rotation) return;
    const curr = currentTransformRef.current;
    group.position.set(curr.x, avatarRootY(lastStateRef.current), curr.z);
    group.rotation.y = curr.yaw + Math.PI;
  }, []);

  return (
    <group
      ref={groupRef}
      name={`Remote_Avatar_${playerId}`}
    >
      <primitive object={rig.root} />

      <Suspense fallback={null}>
        <Text
          position={[0, 1.95, 0]}
          fontSize={0.14}
          color={THEME_HEX.ink}
          outlineWidth={0.015}
          outlineColor={THEME_HEX.canvas}
          anchorX="center"
          anchorY="middle"
        >
          {nickname}
        </Text>
      </Suspense>

      {activeBubble && (
        <group position={[0, 2.35, 0]}>
          <ChatBubble3D
            senderName={nickname}
            bubble={activeBubble}
            onExpired={() =>
              useMultiplayerStore
                .getState()
                .clearExpiredBubble(playerId, activeBubble.id)
            }
          />
        </group>
      )}
    </group>
  );
}

export function RiggedAvatar({ playerId }: RiggedAvatarProps): React.JSX.Element {
  return (
    <Suspense fallback={null}>
      <RiggedAvatarInner playerId={playerId} />
    </Suspense>
  );
}

export function RemoteAvatarsLayer({
  cameraSegment,
  segmentCount,
}: RemoteAvatarsLayerProps): React.JSX.Element {
  const remotePlayerIds = useMultiplayerStore((s) => s.remotePlayerIds);
  const remotePlayers = useMultiplayerStore((s) => s.remotePlayers);

  const visibleIds = useMemo(() => {
    return remotePlayerIds.filter((id) => {
      const player = remotePlayers[id];
      if (!player) return false;
      return isAvatarWithinProximity(player.pose.z, cameraSegment, segmentCount);
    });
  }, [remotePlayerIds, remotePlayers, cameraSegment, segmentCount]);

  return (
    <group name="Remote_Avatars_Layer">
      {visibleIds.map((playerId) => (
        <RiggedAvatar key={playerId} playerId={playerId} />
      ))}
    </group>
  );
}

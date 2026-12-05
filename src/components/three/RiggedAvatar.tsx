'use client';

import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Billboard, Text, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { THEME_HEX } from '@/lib/constants/theme';
import {
  AVATAR_CROSSFADE_S,
  avatarRootY,
  clipForState,
  resolveRemoteAvatarTarget,
  stepAvatarTransformInPlace,
  type AvatarClipName,
  type AvatarTransform,
} from '@/lib/multiplayer/avatarMotion';
import { resolveAvatarPreset } from '@/lib/multiplayer/avatarPresets';
import type { AvatarState } from '@/lib/multiplayer/protocol';
import { clampFrameDelta } from '@/lib/three/rpm';
import { chatBubbleAnchorY, nametagAnchorY } from '@/lib/three/bubbleTexture';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { ChatBubble3D } from './ChatBubble3D';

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
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  const mixer = new THREE.AnimationMixer(root);

  const clipsByName = new Map<AvatarClipName, THREE.AnimationClip>();
  for (const name of ['Idle', 'Walk', 'Sitting'] as const) {
    const clip = clips.find((c) => c.name === name);
    if (clip) {
      clipsByName.set(name, clip);
    }
  }

  const actions = new Map<AvatarClipName, THREE.AnimationAction>();
  let currentAction: THREE.AnimationAction | null = null;
  let currentClipName: AvatarClipName | null = null;
  let isDisposed = false;

  function bindActions() {
    actions.clear();
    for (const [name, clip] of clipsByName.entries()) {
      const action = mixer.clipAction(clip, root);
      action.setLoop(THREE.LoopRepeat, Infinity);
      actions.set(name, action);
    }
    isDisposed = false;
  }

  bindActions();

  const initialIdle = actions.get('Idle') ?? null;
  if (initialIdle) {
    initialIdle.reset().play();
    currentAction = initialIdle;
    currentClipName = 'Idle';
  } else if (warnKey && !warnedMissingIdleUrls.has(warnKey)) {
    warnedMissingIdleUrls.add(warnKey);
    console.warn(`RiggedAvatar: clip "Idle" tidak ditemukan pada ${warnKey}`);
  }

  function play(state: AvatarState) {
    // Recover cleanly after StrictMode simulated unmount->remount, where
    // dispose() stopped actions and uncached root on the same memoised rig.
    if (isDisposed) {
      bindActions();
    }

    const desiredName = clipForState(state);
    const nextAction = actions.get(desiredName) ?? actions.get('Idle') ?? null;
    if (!nextAction) return;
    if (
      nextAction === currentAction &&
      currentClipName === desiredName &&
      nextAction.isRunning()
    ) {
      return;
    }

    nextAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (currentAction && currentAction !== nextAction) {
      // warp=true matches the playback speed of the two clips during the blend.
      nextAction.crossFadeFrom(currentAction, AVATAR_CROSSFADE_S, true);
    }

    currentAction = nextAction;
    currentClipName = desiredName;
  }

  function dispose() {
    mixer.stopAllAction();
    mixer.uncacheRoot(root);
    actions.clear();
    currentAction = null;
    currentClipName = null;
    isDisposed = true;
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
    const state =
      useMultiplayerStore.getState().remotePlayers[playerId]?.pose.state ??
      'idle';
    rig.play(state);
    lastStateRef.current = state;
    return () => {
      rig.dispose();
    };
  }, [rig, playerId]);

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
  // A selector, so the component re-renders only when the state changes, not every frame.
  const avatarState = useMultiplayerStore(
    (s) => s.remotePlayers[playerId]?.pose.state ?? 'idle'
  );

  useFrame((_, rawDelta) => {
    const player = useMultiplayerStore.getState().remotePlayers[playerId];
    const group = groupRef.current;
    if (!player || !group) return;

    const dt = clampFrameDelta(rawDelta);
    const registry = useExhibitionStore.getState().layoutRegistry;
    const target = resolveRemoteAvatarTarget(
      player.pose,
      registry?.seats ?? null,
      targetTransformRef.current
    );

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

      <Billboard position={[0, nametagAnchorY(avatarState), 0]}>
        <Suspense fallback={null}>
          <Text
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
      </Billboard>

      {activeBubble && (
        <group position={[0, chatBubbleAnchorY(avatarState), 0]}>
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

/**
 * Every remote visitor is drawn. A room holds at most 20 players, so the old
 * proximity culling is gone (plan-03 Task 1). The local avatar is never drawn.
 */
export function selectRenderableRemoteIds(
  ids: readonly string[],
  localId: string | null
): string[] {
  return ids.filter((id) => id !== localId);
}

export function RemoteAvatarsLayer(): React.JSX.Element {
  const remotePlayerIds = useMultiplayerStore((s) => s.remotePlayerIds);
  const localId = useMultiplayerStore((s) => s.localPlayer?.id ?? null);

  const visibleIds = useMemo(
    () => selectRenderableRemoteIds(remotePlayerIds, localId),
    [remotePlayerIds, localId]
  );

  return (
    <group name="Remote_Avatars_Layer">
      {visibleIds.map((playerId) => (
        <RiggedAvatar key={playerId} playerId={playerId} />
      ))}
    </group>
  );
}

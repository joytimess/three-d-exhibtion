'use client';

import React, { Suspense, useEffect, useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { createAvatarRig } from '@/components/three/RiggedAvatar';
import { HERO_MODEL_URL } from '@/lib/constants/exhibition';
import { THEME_HEX } from '@/lib/constants/theme';
import { AVATAR_PRESETS, type AvatarPresetId } from '@/lib/multiplayer/avatarPresets';
import { AVATAR_SLOTS, STATUE_POSITION } from '@/lib/onboarding/curtainGeometry';
import { clampFrameDelta } from '@/lib/three/rpm';

/** Bust is 1.5 m tall (PRD-01); scaled up so it reads from the far end of the corridor. */
export const STATUE_SCALE = 1.4;
/** glTF front faces +Z, i.e. toward the visitor walking down the corridor. */
const STATUE_YAW = 0;
const SELECTED_SCALE = 1.06;
const PLATFORM_TOP_Y = 0.1;

class ModelBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: Error): void {
    if (process.env.NODE_ENV !== 'test') {
      console.warn('[onboarding] model failed to load', error);
    }
  }

  override render(): React.ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

function enableShadows(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });
}

function HeroStatue(): React.JSX.Element {
  const { scene } = useGLTF(HERO_MODEL_URL);
  const statue = useMemo(() => scene.clone(true), [scene]);
  useLayoutEffect(() => {
    enableShadows(statue);
  }, [statue]);
  return (
    <primitive
      object={statue}
      position={[STATUE_POSITION.x, STATUE_POSITION.y, STATUE_POSITION.z]}
      rotation={[0, STATUE_YAW, 0]}
      scale={STATUE_SCALE}
    />
  );
}

interface OnboardingAvatarProps {
  presetId: AvatarPresetId;
  modelUrl: string;
  slotIndex: number;
  selected: boolean;
}

function OnboardingAvatar({
  modelUrl,
  slotIndex,
  selected,
}: OnboardingAvatarProps): React.JSX.Element {
  const { scene, animations } = useGLTF(modelUrl);
  const rig = useMemo(
    () => createAvatarRig(scene, animations, modelUrl),
    [scene, animations, modelUrl]
  );
  const ring = useMemo(
    () => ({
      geometry: new THREE.RingGeometry(0.62, 0.74, 48),
      material: new THREE.MeshBasicMaterial({ color: THEME_HEX.accent }),
    }),
    []
  );

  useLayoutEffect(() => {
    enableShadows(rig.root);
  }, [rig]);

  useEffect(() => {
    rig.play('idle');
    return () => {
      rig.dispose();
    };
  }, [rig]);

  useEffect(() => {
    return () => {
      ring.geometry.dispose();
      ring.material.dispose();
    };
  }, [ring]);

  useFrame((_, delta) => {
    rig.mixer.update(clampFrameDelta(delta));
  });

  const slot = AVATAR_SLOTS[slotIndex];
  return (
    <group position={[slot.x, PLATFORM_TOP_Y, slot.z]}>
      <primitive object={rig.root} scale={selected ? SELECTED_SCALE : 1} />
      <mesh
        geometry={ring.geometry}
        material={ring.material}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.012, 0]}
        visible={selected}
      />
    </group>
  );
}

export interface OnboardingModelsProps {
  selectedAvatar: AvatarPresetId;
}

/** Joseph Plateau bust at the end of the corridor and the three rigged avatars. */
export function OnboardingModels({
  selectedAvatar,
}: OnboardingModelsProps): React.JSX.Element {
  return (
    <>
      <ModelBoundary>
        <Suspense fallback={null}>
          <HeroStatue />
        </Suspense>
      </ModelBoundary>
      {AVATAR_PRESETS.map((preset, index) => (
        <ModelBoundary key={preset.id}>
          <Suspense fallback={null}>
            <OnboardingAvatar
              presetId={preset.id}
              modelUrl={preset.modelUrl}
              slotIndex={index}
              selected={preset.id === selectedAvatar}
            />
          </Suspense>
        </ModelBoundary>
      ))}
    </>
  );
}

useGLTF.preload(HERO_MODEL_URL);
AVATAR_PRESETS.forEach((preset) => useGLTF.preload(preset.modelUrl));

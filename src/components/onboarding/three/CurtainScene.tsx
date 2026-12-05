'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AVATAR_PRESETS, type AvatarPresetId } from '@/lib/multiplayer/avatarPresets';
import {
  animateCurtainFolds,
  AVATAR_SLOTS,
  createCurtainResources,
  CURTAIN_CENTER_Y,
  DEFAULT_CURTAIN_OPTIONS,
  ROD_POSITION,
} from '@/lib/onboarding/curtainGeometry';
import { cameraZForProgress, curtainOpenAmount } from '@/lib/onboarding/stages';
import { clampFrameDelta } from '@/lib/three/rpm';
import { OnboardingModels } from './OnboardingModels';

export interface CurtainSceneProps {
  progressRef: React.MutableRefObject<number>;
  avatarPreset: AvatarPresetId;
}

const HALF_WIDTH = DEFAULT_CURTAIN_OPTIONS.width / 2;
const SLIDE_DISTANCE = 5.6;
const GATHER_AMOUNT = 0.56;
const CAMERA_DAMPING = 6;
const EYE_HEIGHT = 1.6;
const LOOK_AT_Y = 1.45;
/** Gaze lifts toward the statue as the visitor reaches the avatars. */
const LOOK_UP_AT_END = 1.15;
const LOOK_AHEAD = 12;
const TRIM_X = HALF_WIDTH - 0.04;
const SKY = '#DCE9F2';
const SUN_COLOR = '#FFF1D6';
const SUN_TARGET: readonly [number, number, number] = [0, 0, -12];

/** Natural daylight: warm low-ish sun from the front, sky/wood-bounce fill, soft shadows. */
function Daylight(): React.JSX.Element {
  const sun = useMemo(() => {
    const light = new THREE.DirectionalLight(SUN_COLOR, 1.9);
    light.position.set(5.6, 22.4, 16);
    light.target.position.set(...SUN_TARGET);
    light.castShadow = true;
    light.shadow.mapSize.set(2048, 2048);
    const cam = light.shadow.camera;
    cam.left = -18;
    cam.right = 18;
    cam.top = 18;
    cam.bottom = -18;
    cam.near = 0.5;
    cam.far = 70;
    light.shadow.bias = -0.0004;
    light.shadow.normalBias = 0.03;
    light.shadow.radius = 4;
    return light;
  }, []);

  useEffect(() => {
    return () => {
      sun.dispose();
    };
  }, [sun]);

  return (
    <>
      <hemisphereLight args={['#F6FAFD', '#b08a62', 1.2]} />
      {/* soft window-like bounce so both white walls read as white */}
      <directionalLight position={[10, 4, -12]} intensity={1.1} color="#FFFFFF" />
      <directionalLight position={[-10, 4, -12]} intensity={1.1} color="#FFFFFF" />
      <primitive object={sun} />
      <primitive object={sun.target} />
    </>
  );
}

function lookUp(progress: number): number {
  const t = Math.min(1, Math.max(0, (progress - 0.62) / 0.28));
  return t * t * (3 - 2 * t);
}

const BASE_FOV = 50;
const MAX_FOV = 80;
const FOCUS_DAMPING = 4;

/** Portrait screens see a narrow slice, so widen the lens a little. */
function fovForAspect(aspect: number): number {
  if (aspect >= 1) return BASE_FOV;
  return Math.min(MAX_FOV, BASE_FOV + (1 - aspect) * 55);
}

function CurtainRig({ progressRef, avatarPreset }: CurtainSceneProps): React.JSX.Element {
  const focusXRef = useRef(0);
  const slotX = AVATAR_SLOTS[Math.max(0, AVATAR_PRESETS.findIndex((p) => p.id === avatarPreset))].x;
  const slotXRef = useRef(slotX);
  slotXRef.current = slotX;
  const resources = useMemo(() => createCurtainResources(), []);
  const leftRef = useRef<THREE.Group>(null);
  const rightRef = useRef<THREE.Group>(null);
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    return () => {
      resources.dispose();
      gl.dispose();
    };
  }, [resources, gl]);

  useFrame((state, delta) => {
    const dt = clampFrameDelta(delta);
    const p = progressRef.current;
    const open = curtainOpenAmount(p);
    const time = state.clock.elapsedTime;
    const scaleX = 1 - open * GATHER_AMOUNT;
    const offset = HALF_WIDTH + open * SLIDE_DISTANCE;

    if (leftRef.current) {
      leftRef.current.position.x = -offset;
      leftRef.current.scale.x = scaleX;
    }
    if (rightRef.current) {
      rightRef.current.position.x = offset;
      rightRef.current.scale.x = scaleX;
    }
    animateCurtainFolds(resources.geometry, resources.base, 'left', time, open);
    animateCurtainFolds(resources.rightGeometry, resources.base, 'right', time, open);

    const camera = state.camera;
    const targetZ = cameraZForProgress(p);
    camera.position.z += (targetZ - camera.position.z) * Math.min(1, CAMERA_DAMPING * dt);
    camera.position.y = EYE_HEIGHT - Math.sin(p * Math.PI) * 0.15;
    const perspective = camera as THREE.PerspectiveCamera;
    const aspect = state.size.width / Math.max(1, state.size.height);
    const fov = fovForAspect(aspect);
    if (Math.abs(perspective.fov - fov) > 0.01) {
      perspective.fov = fov;
      perspective.updateProjectionMatrix();
    }
    // On portrait screens the camera drifts toward the selected avatar at the end.
    const wantX = aspect < 1 ? slotXRef.current * lookUp(p) : 0;
    focusXRef.current += (wantX - focusXRef.current) * Math.min(1, FOCUS_DAMPING * dt);
    camera.position.x = focusXRef.current;
    camera.lookAt(
      focusXRef.current,
      LOOK_AT_Y + LOOK_UP_AT_END * lookUp(p),
      camera.position.z - LOOK_AHEAD
    );
  });

  return (
    <>
      <primitive object={resources.corridor} />
      <mesh
        geometry={resources.rodGeometry}
        material={resources.rodMaterial}
        position={ROD_POSITION as unknown as [number, number, number]}
      />
      <group ref={leftRef} position={[-HALF_WIDTH, CURTAIN_CENTER_Y, 0]}>
        <mesh geometry={resources.geometry} material={resources.curtainMaterial} castShadow />
        <mesh
          geometry={resources.trimGeometry}
          material={resources.trimMaterial}
          position={[TRIM_X, 0, 0.2]}
        />
      </group>
      <group ref={rightRef} position={[HALF_WIDTH, CURTAIN_CENTER_Y, 0]}>
        <mesh geometry={resources.rightGeometry} material={resources.curtainMaterial} castShadow />
        <mesh
          geometry={resources.trimGeometry}
          material={resources.trimMaterial}
          position={[-TRIM_X, 0, 0.2]}
        />
      </group>
    </>
  );
}

export default function CurtainScene({
  progressRef,
  avatarPreset,
}: CurtainSceneProps): React.JSX.Element {
  return (
    <Canvas
      dpr={[1, 2]}
      shadows="soft"
      camera={{ fov: 50, near: 0.1, far: 80, position: [0, EYE_HEIGHT, 7] }}
      flat
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <color attach="background" args={[SKY]} />
      <fog attach="fog" args={[SKY, 16, 46]} />
      <Daylight />
      <CurtainRig progressRef={progressRef} avatarPreset={avatarPreset} />
      <OnboardingModels selectedAvatar={avatarPreset} />
    </Canvas>
  );
}

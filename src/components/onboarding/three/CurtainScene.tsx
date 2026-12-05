'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { THEME_HEX } from '@/lib/constants/theme';
import {
  animateCurtainFolds,
  createCurtainResources,
  DEFAULT_CURTAIN_OPTIONS,
  ROD_POSITION,
} from '@/lib/onboarding/curtainGeometry';
import { cameraZForProgress, curtainOpenAmount } from '@/lib/onboarding/stages';
import { clampFrameDelta } from '@/lib/three/rpm';

export interface CurtainSceneProps {
  progressRef: React.MutableRefObject<number>;
}

const HALF_WIDTH = DEFAULT_CURTAIN_OPTIONS.width / 2;
const SLIDE_DISTANCE = 5.6;
const GATHER_AMOUNT = 0.56;
const CURTAIN_Y = 1.8;
const CAMERA_DAMPING = 6;
const CAMERA_BASE_Y = 1.8;
const LOOK_AT_Y = 1.4;
const LOOK_AHEAD = 12;
const TRIM_X = HALF_WIDTH - 0.04;

function CurtainRig({ progressRef }: CurtainSceneProps): React.JSX.Element {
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

    resources.hero.rotation.y = time * 0.55;
    resources.hero.rotation.x = Math.sin(time * 0.4) * 0.15;

    const camera = state.camera;
    const targetZ = cameraZForProgress(p);
    camera.position.z += (targetZ - camera.position.z) * Math.min(1, CAMERA_DAMPING * dt);
    camera.position.y = CAMERA_BASE_Y - Math.sin(p * Math.PI) * 0.35;
    camera.lookAt(0, LOOK_AT_Y, camera.position.z - LOOK_AHEAD);
  });

  return (
    <>
      <hemisphereLight args={[THEME_HEX.canvas, THEME_HEX.line, 0.95]} />
      <directionalLight position={[6, 12, 10]} intensity={0.85} color={THEME_HEX.surface} />
      <directionalLight position={[-7, 5, 8]} intensity={0.32} color={THEME_HEX.accent} />
      <primitive object={resources.corridor} />
      <mesh
        geometry={resources.rodGeometry}
        material={resources.rodMaterial}
        position={ROD_POSITION as unknown as [number, number, number]}
      />
      <group ref={leftRef} position={[-HALF_WIDTH, CURTAIN_Y, 0]}>
        <mesh geometry={resources.geometry} material={resources.curtainMaterial} />
        <mesh
          geometry={resources.trimGeometry}
          material={resources.trimMaterial}
          position={[TRIM_X, 0, 0.2]}
        />
      </group>
      <group ref={rightRef} position={[HALF_WIDTH, CURTAIN_Y, 0]}>
        <mesh geometry={resources.rightGeometry} material={resources.curtainMaterial} />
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
}: CurtainSceneProps): React.JSX.Element {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ fov: 50, near: 0.1, far: 80, position: [0, CAMERA_BASE_Y, 6] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <color attach="background" args={[THEME_HEX.canvas]} />
      <fog attach="fog" args={[THEME_HEX.canvas, 12, 40]} />
      <CurtainRig progressRef={progressRef} />
    </Canvas>
  );
}

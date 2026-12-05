'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { THEME_HEX } from '@/lib/constants/theme';
import {
  createCurtainResources,
  CURTAIN_TRIM_HEIGHT,
  DEFAULT_CURTAIN_OPTIONS,
} from '@/lib/onboarding/curtainGeometry';
import { cameraZForProgress, curtainOpenAmount } from '@/lib/onboarding/stages';
import { clampFrameDelta } from '@/lib/three/rpm';

export interface CurtainSceneProps {
  progressRef: React.MutableRefObject<number>;
}

const HALF_WIDTH = DEFAULT_CURTAIN_OPTIONS.width / 2;
const CAMERA_DAMPING = 6;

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
    const slide = DEFAULT_CURTAIN_OPTIONS.width * open;
    if (leftRef.current) {
      leftRef.current.position.x = -HALF_WIDTH - slide;
    }
    if (rightRef.current) {
      rightRef.current.position.x = HALF_WIDTH + slide;
    }
    const targetZ = cameraZForProgress(p);
    const camera = state.camera;
    camera.position.z +=
      (targetZ - camera.position.z) * Math.min(1, CAMERA_DAMPING * dt);
  });

  const halfHeight = DEFAULT_CURTAIN_OPTIONS.height / 2;

  return (
    <>
      <ambientLight intensity={0.9} />
      <directionalLight position={[2, 4, 6]} intensity={0.8} />
      <primitive object={resources.corridor} />
      {[leftRef, rightRef].map((ref, index) => (
        <group
          key={index === 0 ? 'left' : 'right'}
          ref={ref}
          position={[(index === 0 ? -1 : 1) * HALF_WIDTH, 0, 0]}
        >
          <mesh geometry={resources.geometry} material={resources.curtainMaterial} />
          <mesh
            geometry={resources.trimGeometry}
            material={resources.trimMaterial}
            position={[0, -halfHeight + CURTAIN_TRIM_HEIGHT / 2, 0]}
          />
        </group>
      ))}
    </>
  );
}

export default function CurtainScene({
  progressRef,
}: CurtainSceneProps): React.JSX.Element {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ fov: 55, near: 0.1, far: 80, position: [0, 0, 6] }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <color attach="background" args={[THEME_HEX.ink]} />
      <CurtainRig progressRef={progressRef} />
    </Canvas>
  );
}

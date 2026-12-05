'use client';

import React, { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { BoothErrorBoundary } from '@/components/three/BoothErrorBoundary';
import { NORMALIZED_MODEL_SIZE } from '@/lib/constants/exhibition';
import { showcaseRpm, type ShowcaseWork } from '@/lib/home/showcase';
import { cloneObjectWithOwnedResources, disposeObject3D } from '@/lib/three/dispose';
import { normalizeGlbToPedestal } from '@/lib/three/normalize';
import { clampFrameDelta, computeRotationStep } from '@/lib/three/rpm';
import { isWebGL2Supported } from '@/lib/vr/deviceCheck';

const LOOK_AT_Y = 0.24;

function CameraAim(): null {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    camera.lookAt(0, LOOK_AT_Y, 0);
  }, [camera]);
  return null;
}

function ShowcaseModel({ work }: { work: ShowcaseWork }): React.JSX.Element | null {
  const gltf = useGLTF(work.modelUrl);
  const pivotRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const [model, setModel] = useState<THREE.Object3D | null>(null);
  const [pivotY, setPivotY] = useState<number>(NORMALIZED_MODEL_SIZE / 2);

  useLayoutEffect(() => {
    const instance = cloneObjectWithOwnedResources(gltf.scene);
    let bounds: { y: number };
    try {
      bounds = normalizeGlbToPedestal(instance, NORMALIZED_MODEL_SIZE, 0).boundingSize;
    } catch (error) {
      disposeObject3D(instance);
      throw error;
    }
    const half = Math.max(0, bounds.y / 2);
    instance.position.y -= half;
    instance.updateMatrixWorld(true);
    setPivotY(half);
    setModel(instance);

    let mixer: THREE.AnimationMixer | null = null;
    if (work.interactionType === 'animation_clip' && gltf.animations.length > 0) {
      mixer = new THREE.AnimationMixer(instance);
      for (const clip of gltf.animations) mixer.clipAction(clip).play();
      mixerRef.current = mixer;
    }

    return () => {
      if (mixer) {
        mixer.stopAllAction();
        mixer.uncacheRoot(instance);
      }
      mixerRef.current = null;
      disposeObject3D(instance);
      setModel(null);
    };
  }, [gltf.scene, gltf.animations, work.interactionType]);

  useFrame((_, rawDelta) => {
    const dt = clampFrameDelta(rawDelta);
    if (mixerRef.current) {
      mixerRef.current.update(dt);
      return;
    }
    if (pivotRef.current) {
      const axis = work.interactionType === 'axis_spin' ? work.spinAxis ?? 'y' : 'y';
      pivotRef.current.rotation[axis] += computeRotationStep(showcaseRpm(work), dt, true);
    }
  });

  if (!model) return null;
  return (
    <group ref={pivotRef} position={[0, pivotY, 0]}>
      <primitive object={model} />
    </group>
  );
}

export interface ShowcaseCanvasProps {
  work: ShowcaseWork;
}

/** Transparent, control-free 3D stage: swipe/arrow input is handled by the parent. */
export default function ShowcaseCanvas({ work }: ShowcaseCanvasProps): React.JSX.Element | null {
  const [supported, setSupported] = useState(false);
  useEffect(() => setSupported(isWebGL2Supported()), []);
  if (!supported) return null;

  return (
    <Canvas
      dpr={[1, 1.75]}
      gl={{ alpha: true, antialias: true }}
      camera={{ position: [0, 0.55, 1.45], fov: 45, near: 0.05, far: 50 }}
      style={{ width: '100%', height: '100%', touchAction: 'pan-y' }}
    >
      <CameraAim />
      <ambientLight intensity={0.9} />
      <hemisphereLight args={['#FFFFFF', '#DEDBC8', 0.8]} />
      <directionalLight position={[3, 5, 4]} intensity={1.1} />
      <directionalLight position={[-3, 2, -4]} intensity={0.5} />
      <BoothErrorBoundary boothTitle={work.title} baseY={0}>
        <Suspense fallback={null}>
          <ShowcaseModel key={work.id} work={work} />
        </Suspense>
      </BoothErrorBoundary>
    </Canvas>
  );
}

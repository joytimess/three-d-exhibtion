'use client';

import React, { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import { NORMALIZED_MODEL_SIZE } from '@/lib/constants/exhibition';
import { disposeObject3D } from '@/lib/three/dispose';
import { normalizeGlbToPedestal } from '@/lib/three/normalize';
import {
  clampFrameDelta,
  computeClipTimeScale,
  computeRotationStep,
} from '@/lib/three/rpm';
import type { InteractionType, SpinAxis } from '@/types/database';
import { BoothErrorBoundary } from './BoothErrorBoundary';
import { isWebGL2Supported } from './SceneCanvas';

export interface Inspect3DCanvasProps {
  modelUrl: string;
  title?: string;
  interactionType: InteractionType;
  spinAxis: SpinAxis | null;
  rpm: number;
  defaultRpm: number;
  isPlaying: boolean;
  className?: string;
}

const CLONEABLE_TEXTURE_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'aoMap',
  'lightMap',
  'alphaMap',
  'bumpMap',
  'envMap',
] as const;

function cloneMaterialWithTextures(mat: THREE.Material): THREE.Material {
  const clonedMat = mat.clone();
  const record = clonedMat as unknown as Record<string, unknown>;
  for (const key of CLONEABLE_TEXTURE_KEYS) {
    const tex = record[key];
    if (tex instanceof THREE.Texture) {
      const clonedTex = tex.clone();
      clonedTex.needsUpdate = true;
      record[key] = clonedTex;
    }
  }
  return clonedMat;
}

function cloneOwnedScene(source: THREE.Object3D): THREE.Object3D {
  const cloned = source.clone(true);
  cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.clone === 'function') {
      mesh.geometry = mesh.geometry.clone();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map(cloneMaterialWithTextures);
      } else {
        mesh.material = cloneMaterialWithTextures(mesh.material);
      }
    }
  });
  return cloned;
}

interface InspectableModelProps {
  modelUrl: string;
  interactionType: InteractionType;
  spinAxis: SpinAxis | null;
  rpm: number;
  defaultRpm: number;
  isPlaying: boolean;
}

function InspectableModel({
  modelUrl,
  interactionType,
  spinAxis,
  rpm,
  defaultRpm,
  isPlaying,
}: InspectableModelProps): React.JSX.Element | null {
  const gltf = useGLTF(modelUrl);
  const pivotRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const [normalizedModel, setNormalizedModel] = useState<THREE.Object3D | null>(
    null
  );

  useLayoutEffect(() => {
    const instance = cloneOwnedScene(gltf.scene);
    normalizeGlbToPedestal(instance, NORMALIZED_MODEL_SIZE, 0);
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
    <group ref={pivotRef} name="Inspect3D_Pivot">
      <primitive object={normalizedModel} />
    </group>
  );
}

export default function Inspect3DCanvas({
  modelUrl,
  title = 'Pratinjau 3D',
  interactionType,
  spinAxis,
  rpm,
  defaultRpm,
  isPlaying,
  className = 'h-full w-full',
}: Inspect3DCanvasProps): React.JSX.Element {
  const [webgl2Available, setWebgl2Available] = useState<boolean | null>(null);

  useEffect(() => {
    setWebgl2Available(isWebGL2Supported());
  }, []);

  if (webgl2Available === null) {
    return (
      <div className="flex h-full min-h-[280px] w-full items-center justify-center bg-slate-950 text-sm text-slate-400">
        Memuat viewer 3D...
      </div>
    );
  }

  if (!webgl2Available) {
    return (
      <div
        role="alert"
        className="flex h-full min-h-[280px] w-full items-center justify-center bg-slate-950 p-6 text-center text-sm text-amber-300"
      >
        WebGL 2.0 diperlukan untuk menampilkan inspeksi objek 3D.
      </div>
    );
  }

  return (
    <div className={className}>
      <Canvas
        dpr={[1, 2]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        camera={{ position: [0, 0.75, 1.9], fov: 45, near: 0.05, far: 50 }}
      >
        <color attach="background" args={['#090d16']} />
        <ambientLight intensity={0.85} />
        <hemisphereLight args={['#f8fafc', '#1e293b', 0.75]} />
        <directionalLight position={[3, 5, 4]} intensity={0.9} />
        <directionalLight position={[-3, 2, -4]} intensity={0.4} />

        {/* Subtle reference stage disc */}
        <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.75, 32]} />
          <meshStandardMaterial color="#1e293b" roughness={0.85} />
        </mesh>

        <BoothErrorBoundary boothTitle={title}>
          <Suspense
            fallback={
              <mesh position={[0, 0.45, 0]}>
                <boxGeometry args={[0.5, 0.5, 0.5]} />
                <meshStandardMaterial color="#334155" wireframe />
              </mesh>
            }
          >
            <InspectableModel
              modelUrl={modelUrl}
              interactionType={interactionType}
              spinAxis={spinAxis}
              rpm={rpm}
              defaultRpm={defaultRpm}
              isPlaying={isPlaying}
            />
          </Suspense>
        </BoothErrorBoundary>

        <OrbitControls
          makeDefault
          enablePan={false}
          minDistance={0.9}
          maxDistance={3.2}
          target={[0, 0.45, 0]}
        />
      </Canvas>
    </div>
  );
}

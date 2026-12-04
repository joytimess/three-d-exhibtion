'use client';

import React, { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { Text, useGLTF } from '@react-three/drei';
import {
  NORMALIZED_MODEL_SIZE,
  PEDESTAL_HEIGHT,
} from '@/lib/constants/exhibition';
import { disposeObject3D, disposeTexture } from '@/lib/three/dispose';
import {
  calculateBoothTransform,
  getBoothLoadZone,
} from '@/lib/three/layout';
import { normalizeGlbToPedestal } from '@/lib/three/normalize';
import type { Booth } from '@/types/database';
import { BoothErrorBoundary } from './BoothErrorBoundary';

export interface BoothSlotProps {
  booth: Booth;
  cameraSegment: number;
  onSelectPoster: (boothId: string) => void;
  onSelectModel: (boothId: string) => void;
}

const POSTER_LOCAL_Z = -1.78;
const POSTER_LOCAL_Y = 2.2;
const POSTER_WIDTH = 1.6;
const POSTER_HEIGHT = 2.0;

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

function cloneWithOwnedResources(source: THREE.Object3D): THREE.Object3D {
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

interface ActiveBoothModelProps {
  modelUrl: string;
  modelNodeName: string;
  boothId: string;
  onSelectModel: (boothId: string) => void;
}

function ActiveBoothModel({
  modelUrl,
  modelNodeName,
  boothId,
  onSelectModel,
}: ActiveBoothModelProps): React.JSX.Element | null {
  const gltf = useGLTF(modelUrl);
  const [normalizedScene, setNormalizedScene] = useState<THREE.Object3D | null>(
    null
  );

  useLayoutEffect(() => {
    const instance = cloneWithOwnedResources(gltf.scene);
    normalizeGlbToPedestal(instance, NORMALIZED_MODEL_SIZE, PEDESTAL_HEIGHT);
    setNormalizedScene(instance);

    return () => {
      disposeObject3D(instance);
      setNormalizedScene(null);
    };
  }, [gltf.scene]);

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    onSelectModel(boothId);
  };

  if (!normalizedScene) {
    return null;
  }

  return (
    <group
      name={modelNodeName}
      userData={{ boothId, interactable: 'model' }}
      onClick={handleClick}
    >
      <primitive object={normalizedScene} />
    </group>
  );
}

interface ActiveBoothPosterProps {
  posterUrl: string;
  posterNodeName: string;
  boothId: string;
  title: string;
  onSelectPoster: (boothId: string) => void;
}

function ActiveBoothPoster({
  posterUrl,
  posterNodeName,
  boothId,
  title,
  onSelectPoster,
}: ActiveBoothPosterProps): React.JSX.Element {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    if (!posterUrl || typeof window === 'undefined') {
      return;
    }

    let cancelled = false;
    let loadedTexture: THREE.Texture | null = null;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');

    loader.load(
      posterUrl,
      (tex) => {
        if (cancelled) {
          disposeTexture(tex);
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        loadedTexture = tex;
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
      disposeTexture(loadedTexture);
      setTexture(null);
    };
  }, [posterUrl]);

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    onSelectPoster(boothId);
  };

  return (
    <group
      name={posterNodeName}
      position={[0, POSTER_LOCAL_Y, POSTER_LOCAL_Z]}
      userData={{ boothId, interactable: 'poster' }}
      onClick={handleClick}
    >
      <mesh name={posterNodeName}>
        <planeGeometry args={[POSTER_WIDTH, POSTER_HEIGHT]} />
        {texture ? (
          <meshBasicMaterial map={texture} />
        ) : (
          <meshStandardMaterial color="#1e293b" roughness={0.7} />
        )}
      </mesh>
      {!texture && (
        <Text
          position={[0, 0, 0.02]}
          fontSize={0.14}
          color="#cbd5e1"
          anchorX="center"
          anchorY="middle"
          maxWidth={1.4}
          textAlign="center"
        >
          {title}
        </Text>
      )}
    </group>
  );
}

function BoothPlaceholder({
  title,
  modelNodeName,
  posterNodeName,
}: {
  title: string;
  modelNodeName: string;
  posterNodeName: string;
}): React.JSX.Element {
  return (
    <group name="Booth_Placeholder">
      <mesh name={modelNodeName} position={[0, PEDESTAL_HEIGHT + 0.45, 0]}>
        <boxGeometry args={[0.6, 0.6, 0.6]} />
        <meshStandardMaterial color="#334155" roughness={0.8} />
      </mesh>
      <mesh
        name={posterNodeName}
        position={[0, POSTER_LOCAL_Y, POSTER_LOCAL_Z]}
      >
        <planeGeometry args={[POSTER_WIDTH, POSTER_HEIGHT]} />
        <meshStandardMaterial color="#1e293b" roughness={0.9} />
      </mesh>
      <Text
        position={[0, PEDESTAL_HEIGHT + 0.95, 0]}
        fontSize={0.12}
        color="#94a3b8"
        anchorX="center"
        anchorY="middle"
        maxWidth={1.4}
      >
        {title}
      </Text>
    </group>
  );
}

export function BoothSlot({
  booth,
  cameraSegment,
  onSelectPoster,
  onSelectModel,
}: BoothSlotProps): React.JSX.Element | null {
  const wasActiveRef = useRef(false);

  const transform =
    booth.slot_index !== null ? calculateBoothTransform(booth.slot_index) : null;
  const zone = transform
    ? getBoothLoadZone(transform.segmentIndex, cameraSegment)
    : 'dispose';

  useEffect(() => {
    if (zone === 'active') {
      wasActiveRef.current = true;
    } else if (zone === 'dispose' && wasActiveRef.current) {
      wasActiveRef.current = false;
      useGLTF.clear(booth.model_url);
    }
  }, [zone, booth.model_url]);

  useEffect(() => {
    const modelUrl = booth.model_url;
    return () => {
      if (wasActiveRef.current) {
        wasActiveRef.current = false;
        useGLTF.clear(modelUrl);
      }
    };
  }, [booth.model_url]);

  if (!transform || zone === 'dispose') {
    return null;
  }

  return (
    <group
      name={`Booth_Slot_${booth.slot_index}`}
      position={[transform.x, 0, transform.z]}
      rotation={[0, transform.rotationY, 0]}
      userData={{ boothId: booth.id, segmentIndex: transform.segmentIndex }}
    >
      {zone === 'placeholder' ? (
        <BoothPlaceholder
          title={booth.title}
          modelNodeName={transform.modelNodeName}
          posterNodeName={transform.posterNodeName}
        />
      ) : (
        <>
          <BoothErrorBoundary
            boothTitle={booth.title}
            boothDescription={booth.description}
          >
            <Suspense
              fallback={
                <BoothPlaceholder
                  title={booth.title}
                  modelNodeName={transform.modelNodeName}
                  posterNodeName={transform.posterNodeName}
                />
              }
            >
              <ActiveBoothModel
                modelUrl={booth.model_url}
                modelNodeName={transform.modelNodeName}
                boothId={booth.id}
                onSelectModel={onSelectModel}
              />
            </Suspense>
          </BoothErrorBoundary>

          <ActiveBoothPoster
            posterUrl={booth.poster_url}
            posterNodeName={transform.posterNodeName}
            boothId={booth.id}
            title={booth.title}
            onSelectPoster={onSelectPoster}
          />

          {/* Booth Title Plaque on front of pedestal */}
          <Text
            position={[0, 0.72, 0.62]}
            fontSize={0.11}
            color="#e2e8f0"
            anchorX="center"
            anchorY="middle"
            maxWidth={1.1}
            textAlign="center"
          >
            {booth.title}
          </Text>
        </>
      )}
    </group>
  );
}

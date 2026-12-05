'use client';

import React, {
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { Text, useGLTF } from '@react-three/drei';
import {
  NORMALIZED_MODEL_SIZE,
  PEDESTAL_HEIGHT,
} from '@/lib/constants/exhibition';
import {
  cloneObjectWithOwnedResources,
  disposeObject3D,
  disposeTexture,
} from '@/lib/three/dispose';
import {
  calculateBoothTransform,
  getBoothLoadZone,
} from '@/lib/three/layout';
import type { DistanceLoadZone, SlotAnchor } from '@/lib/three/layoutC';
import { normalizeGlbToPedestal } from '@/lib/three/normalize';
import type { Booth } from '@/types/database';
import { BoothErrorBoundary } from './BoothErrorBoundary';

export interface BoothSlotProps {
  booth: Booth;
  cameraSegment?: number;
  anchor?: SlotAnchor;
  zone?: DistanceLoadZone;
  onSelectPoster: (boothId: string) => void;
  onSelectModel: (boothId: string) => void;
}

const POSTER_LOCAL_Z = -1.78;
const POSTER_LOCAL_Y = 2.2;
const POSTER_WIDTH = 1.6;
const POSTER_HEIGHT = 2.0;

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
    const instance = cloneObjectWithOwnedResources(gltf.scene);
    try {
      normalizeGlbToPedestal(instance, NORMALIZED_MODEL_SIZE, PEDESTAL_HEIGHT);
    } catch (error) {
      disposeObject3D(instance);
      throw error;
    }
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
        <Suspense fallback={null}>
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
        </Suspense>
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
      <Suspense fallback={null}>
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
      </Suspense>
    </group>
  );
}

export function BoothSlot({
  booth,
  cameraSegment = 0,
  anchor,
  zone: explicitZone,
  onSelectPoster,
  onSelectModel,
}: BoothSlotProps): React.JSX.Element | null {
  const wasActiveRef = useRef(false);

  const legacyTransform =
    !anchor && booth.slot_index !== null
      ? calculateBoothTransform(booth.slot_index)
      : null;

  const resolvedZone: DistanceLoadZone = explicitZone
    ? explicitZone
    : legacyTransform
      ? (() => {
          const z = getBoothLoadZone(legacyTransform.segmentIndex, cameraSegment);
          return z === 'dispose' ? 'unloaded' : z;
        })()
      : 'unloaded';

  const hasPlacement = Boolean(anchor || legacyTransform);
  const slotNum = String((booth.slot_index ?? 0) + 1).padStart(2, '0');
  const modelNodeName = anchor
    ? `Slot_Model_${slotNum}`
    : legacyTransform?.modelNodeName ?? `Slot_Model_${slotNum}`;
  const posterNodeName = anchor
    ? `Slot_Poster_${slotNum}`
    : legacyTransform?.posterNodeName ?? `Slot_Poster_${slotNum}`;
  const groupPos: [number, number, number] = anchor
    ? [anchor.position[0], anchor.position[1] - 1.0, anchor.position[2]]
    : legacyTransform
      ? [legacyTransform.x, 0, legacyTransform.z]
      : [0, 0, 0];
  const groupYaw = anchor
    ? anchor.yaw
    : legacyTransform?.rotationY ?? 0;

  useEffect(() => {
    if (resolvedZone === 'active') {
      wasActiveRef.current = true;
    } else if (resolvedZone === 'unloaded' && wasActiveRef.current) {
      wasActiveRef.current = false;
      useGLTF.clear(booth.model_url);
    }
  }, [resolvedZone, booth.model_url]);

  useEffect(() => {
    const modelUrl = booth.model_url;
    return () => {
      if (wasActiveRef.current) {
        wasActiveRef.current = false;
        useGLTF.clear(modelUrl);
      }
    };
  }, [booth.model_url]);

  if (!hasPlacement || resolvedZone === 'unloaded') {
    return null;
  }

  return (
    <group
      name={`Booth_Slot_${booth.slot_index}`}
      position={groupPos}
      rotation={[0, groupYaw, 0]}
      userData={{
        boothId: booth.id,
        segmentIndex: legacyTransform?.segmentIndex ?? Math.floor(booth.slot_index / 4),
      }}
    >
      {resolvedZone === 'placeholder' ? (
        <BoothPlaceholder
          title={booth.title}
          modelNodeName={modelNodeName}
          posterNodeName={posterNodeName}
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
                  modelNodeName={modelNodeName}
                  posterNodeName={posterNodeName}
                />
              }
            >
              <ActiveBoothModel
                modelUrl={booth.model_url}
                modelNodeName={modelNodeName}
                boothId={booth.id}
                onSelectModel={onSelectModel}
              />
            </Suspense>
          </BoothErrorBoundary>

          <ActiveBoothPoster
            posterUrl={booth.poster_url}
            posterNodeName={posterNodeName}
            boothId={booth.id}
            title={booth.title}
            onSelectPoster={onSelectPoster}
          />

          {/* Booth Title Plaque on front of pedestal */}
          <Suspense fallback={null}>
            <Text
              position={[0, 0.72, 0.62]}
              fontSize={0.11}
              color="#18171F"
              anchorX="center"
              anchorY="middle"
              maxWidth={1.1}
              textAlign="center"
            >
              {booth.title}
            </Text>
          </Suspense>
        </>
      )}
    </group>
  );
}

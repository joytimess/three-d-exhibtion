'use client';

import React, {
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import {
  slotModelGroupProps,
  type SlotModelGroupProps,
} from '@/lib/three/boothSlotPlacement';
import type { DistanceLoadZone, SlotAnchor } from '@/lib/three/layoutC';
import {
  cloneObjectWithOwnedResources,
  disposeObject3D,
} from '@/lib/three/dispose';
import { fitGlbToSlotVolume } from '@/lib/three/normalize';
import type { BoothWithCategory } from '@/types/database';
import { BoothErrorBoundary } from './BoothErrorBoundary';

export interface BoothSlotProps {
  booth: BoothWithCategory;
  /** 0-based, 0..31. */
  slotIndex: number;
  /** Slot_Model_NN anchor from the Layout C registry. */
  anchor: SlotAnchor;
  /** Slot_Poster_NN mesh from the registry. Used by the poster in a later task. */
  posterMesh: THREE.Mesh | null;
  zone: DistanceLoadZone;
}

interface ActiveBoothModelProps {
  modelUrl: string;
  groupProps: SlotModelGroupProps;
}

function ActiveBoothModel({
  modelUrl,
  groupProps,
}: ActiveBoothModelProps): React.JSX.Element | null {
  const gltf = useGLTF(modelUrl);
  const [fitted, setFitted] = useState<THREE.Object3D | null>(null);

  useLayoutEffect(() => {
    const instance = cloneObjectWithOwnedResources(gltf.scene);
    try {
      fitGlbToSlotVolume(instance);
    } catch (error) {
      disposeObject3D(instance);
      throw error;
    }
    setFitted(instance);

    return () => {
      disposeObject3D(instance);
      setFitted(null);
    };
  }, [gltf.scene]);

  if (!fitted) {
    return null;
  }

  return (
    <group {...groupProps}>
      <primitive object={fitted} />
    </group>
  );
}

/**
 * One booth on its Layout C slot. Loads the model only in the active zone, so
 * distant booths hold no GPU resources. The model is wrapped in its own error
 * boundary, so a broken GLB affects only its slot.
 */
export function BoothSlot({
  booth,
  slotIndex,
  anchor,
  zone,
}: BoothSlotProps): React.JSX.Element | null {
  const wasActiveRef = useRef(false);

  useEffect(() => {
    if (zone === 'active') {
      wasActiveRef.current = true;
    } else if (zone === 'unloaded' && wasActiveRef.current) {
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

  if (zone === 'unloaded') {
    return null;
  }

  return (
    <group>
      {zone === 'active' && (
        <BoothErrorBoundary
          boothTitle={booth.title}
          boothDescription={booth.description}
        >
          <Suspense fallback={null}>
            <ActiveBoothModel
              modelUrl={booth.model_url}
              groupProps={slotModelGroupProps(slotIndex, anchor, booth.id)}
            />
          </Suspense>
        </BoothErrorBoundary>
      )}
    </group>
  );
}

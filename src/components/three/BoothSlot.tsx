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
  disposeTexture,
} from '@/lib/three/dispose';
import { fitGlbToSlotVolume } from '@/lib/three/normalize';
import {
  applyPosterTexture,
  configurePosterTexture,
  POSTER_FRAME_ASPECT,
} from '@/lib/three/posterMaterial';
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
    instance.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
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
      {/* Invisible pedestal-top pick volume so slender 3D devices are effortless to click. */}
      <mesh
        name={`${groupProps.name}_Pick`}
        position={[0, 0.44, 0]}
        castShadow={false}
        receiveShadow={false}
        userData={groupProps.userData}
      >
        <boxGeometry args={[0.72, 0.88, 0.72]} />
        <meshBasicMaterial
          transparent
          opacity={0}
          depthWrite={false}
          colorWrite={false}
        />
      </mesh>
    </group>
  );
}

const warnedPosterUrls = new Set<string>();

interface SlotPosterProps {
  mesh: THREE.Mesh;
  url: string;
  boothId: string;
}

/**
 * Loads the poster and puts it on this slot's mesh. Renders nothing. On failure
 * the mesh keeps its canvas material, and the warning is logged once per URL.
 * The poster mesh is tagged interactable immediately so clicks work even before
 * the image finishes streaming.
 */
function SlotPoster({ mesh, url, boothId }: SlotPosterProps): null {
  useEffect(() => {
    mesh.userData = { ...mesh.userData, interactable: 'poster', boothId };
    return () => {
      if (mesh.userData?.boothId === boothId) {
        delete mesh.userData.interactable;
        delete mesh.userData.boothId;
      }
    };
  }, [mesh, boothId]);

  useEffect(() => {
    if (!url || typeof window === 'undefined') {
      return;
    }

    let cancelled = false;
    let loaded: THREE.Texture | null = null;
    let restore: (() => void) | null = null;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');

    loader.load(
      url,
      (tex) => {
        if (cancelled) {
          disposeTexture(tex);
          return;
        }
        const image = tex.image as { width?: number; height?: number } | undefined;
        const imageAspect =
          image?.width && image?.height ? image.width / image.height : POSTER_FRAME_ASPECT;
        configurePosterTexture(tex, imageAspect);
        loaded = tex;
        restore = applyPosterTexture(mesh, tex, boothId);
      },
      undefined,
      () => {
        if (!warnedPosterUrls.has(url)) {
          warnedPosterUrls.add(url);
          console.warn(`[poster] gagal memuat gambar: ${url}`);
        }
      }
    );

    return () => {
      cancelled = true;
      restore?.();
      disposeTexture(loaded);
    };
  }, [mesh, url, boothId]);

  return null;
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
  posterMesh,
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
      {posterMesh && (
        <SlotPoster
          mesh={posterMesh}
          url={booth.poster_url}
          boothId={booth.id}
        />
      )}
    </group>
  );
}

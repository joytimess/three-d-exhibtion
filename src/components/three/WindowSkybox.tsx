'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  buildClearDaySkyGeometry,
  CLEAR_DAY_SKY_RADIUS_M,
  createClearDaySkyMaterial,
} from '@/lib/three/clearDaySky';

const NOOP_RAYCAST = () => {};

/**
 * Permanent clear-day sky dome. Procedural, no texture, centred on the camera
 * so galleries beyond the sphere radius never clip outside it.
 */
export function WindowSkybox(): React.JSX.Element {
  const meshRef = useRef<THREE.Mesh>(null);
  const geometry = useMemo(
    () => buildClearDaySkyGeometry(CLEAR_DAY_SKY_RADIUS_M),
    []
  );
  const material = useMemo(() => createClearDaySkyMaterial(), []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  // Zero allocations per frame: reuse the mesh position vector.
  useFrame((state) => {
    const mesh = meshRef.current;
    if (mesh && mesh.position && state.camera?.position) {
      mesh.position.copy(state.camera.position);
    }
  });

  return (
    <mesh
      ref={meshRef}
      name="Window_Skybox_ClearDay"
      frustumCulled={false}
      renderOrder={-10}
      raycast={NOOP_RAYCAST}
      geometry={geometry}
      material={material}
    />
  );
}

'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { disposeTexture } from '@/lib/three/dispose';

export const DEFAULT_SKYBOX_URL = '/textures/skybox-360.webp' as const;

export interface WindowSkyboxProps {
  textureUrl?: string;
}

const NOOP_RAYCAST = () => {};

export function WindowSkybox({
  textureUrl = DEFAULT_SKYBOX_URL,
}: WindowSkyboxProps): React.JSX.Element {
  const meshRef = useRef<THREE.Mesh>(null);
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    if (!textureUrl || typeof window === 'undefined') {
      return;
    }

    let cancelled = false;
    let activeTexture: THREE.Texture | null = null;
    const loader = new THREE.TextureLoader();

    loader.load(
      textureUrl,
      (loaded) => {
        if (cancelled) {
          disposeTexture(loaded);
          return;
        }
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.mapping = THREE.EquirectangularReflectionMapping;
        loaded.needsUpdate = true;
        activeTexture = loaded;
        setTexture(loaded);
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
      if (activeTexture) {
        disposeTexture(activeTexture);
        activeTexture = null;
      }
      setTexture(null);
    };
  }, [textureUrl]);

  // Keep skybox centered on camera (zero allocations) so auto-expand galleries > 120m never clip outside
  useFrame((state) => {
    const mesh = meshRef.current;
    if (mesh && mesh.position && state.camera?.position) {
      mesh.position.copy(state.camera.position);
    }
  });

  return (
    <mesh
      ref={meshRef}
      name="Window_Skybox_360"
      frustumCulled={false}
      renderOrder={-10}
      raycast={NOOP_RAYCAST}
    >
      <sphereGeometry args={[120, 24, 16]} />
      {texture ? (
        <meshBasicMaterial
          key={`skybox-tex-${texture.uuid}`}
          map={texture}
          side={THREE.BackSide}
          depthWrite={false}
          toneMapped={false}
        />
      ) : (
        <meshBasicMaterial
          key="skybox-fallback"
          color="#1e3a5f"
          side={THREE.BackSide}
          depthWrite={false}
        />
      )}
    </mesh>
  );
}

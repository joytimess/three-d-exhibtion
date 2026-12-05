'use client';

import React, { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { HYBRID_LIGHTING } from '@/lib/three/lightingConfig';
import { createRoomEnvironmentMap } from '@/lib/three/roomEnvironment';

/**
 * Hybrid lighting: one hemisphere (ambient fill), one directional sun and a
 * PMREM room environment for reflections. No point, spot or ambient lights, so
 * the baked lightmap atlases stay the only shadow source.
 */
export function HybridLighting(): React.JSX.Element {
  const { gl, scene } = useThree();

  useEffect(() => {
    const env = createRoomEnvironmentMap(gl);
    scene.environment = env.texture;
    scene.environmentIntensity = HYBRID_LIGHTING.environmentIntensity;
    return () => {
      scene.environment = null;
      env.dispose();
    };
  }, [gl, scene]);

  return (
    <>
      <hemisphereLight
        args={[
          HYBRID_LIGHTING.hemisphere.sky,
          HYBRID_LIGHTING.hemisphere.ground,
          HYBRID_LIGHTING.hemisphere.intensity,
        ]}
      />
      <directionalLight
        color={HYBRID_LIGHTING.sun.color}
        intensity={HYBRID_LIGHTING.sun.intensity}
        position={HYBRID_LIGHTING.sun.position}
      />
    </>
  );
}

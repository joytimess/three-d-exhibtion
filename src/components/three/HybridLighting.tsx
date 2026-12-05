'use client';

import React, { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { HYBRID_LIGHTING } from '@/lib/three/lightingConfig';
import { createRoomEnvironmentMap } from '@/lib/three/roomEnvironment';

/**
 * Calibrated realistic-hybrid lighting: one warm hemisphere fill, one soft
 * shadow-casting directional sun, and a PMREM room environment for satin
 * wood/brass reflections. Keeps zero point, spot, or ambient lights so frame
 * rates remain smooth while rendering ~45% realistic grounded shadows.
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

  const { shadow } = HYBRID_LIGHTING;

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
        castShadow
        color={HYBRID_LIGHTING.sun.color}
        intensity={HYBRID_LIGHTING.sun.intensity}
        position={HYBRID_LIGHTING.sun.position}
        shadow-mapSize={[shadow.mapSize, shadow.mapSize]}
        shadow-camera-left={-shadow.bounds}
        shadow-camera-right={shadow.bounds}
        shadow-camera-top={shadow.bounds}
        shadow-camera-bottom={-shadow.bounds}
        shadow-camera-near={shadow.near}
        shadow-camera-far={shadow.far}
        shadow-bias={shadow.bias}
        shadow-normalBias={shadow.normalBias}
        shadow-radius={shadow.radius}
      />
    </>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { LAYOUT_C_SPAWN } from '@/lib/constants/exhibition';
import { applyHybridToneMapping } from '@/lib/three/lightingConfig';
import { isWebGL2Supported } from '@/lib/vr/deviceCheck';
import { HybridLighting } from './HybridLighting';

export { isWebGL2Supported };

export interface SceneCanvasProps {
  children?: React.ReactNode;
  className?: string;
}

export default function SceneCanvas({
  children,
  className = 'h-full w-full',
}: SceneCanvasProps) {
  const [webgl2Available, setWebgl2Available] = useState<boolean | null>(null);

  useEffect(() => {
    setWebgl2Available(isWebGL2Supported());
  }, []);

  if (webgl2Available === null) {
    return (
      <div className="flex h-full min-h-[240px] w-full items-center justify-center rounded-xl border border-line bg-muted text-sm text-ink-soft">
        Memeriksa dukungan WebGL 2.0...
      </div>
    );
  }

  if (!webgl2Available) {
    return (
      <div
        role="alert"
        className="flex h-full min-h-[240px] w-full flex-col items-center justify-center rounded-xl border border-warning bg-surface p-6 text-center"
      >
        <p className="text-base font-semibold text-ink">
          Perangkat atau browser Anda belum mendukung WebGL 2.0
        </p>
        <p className="mt-2 max-w-md text-sm text-ink-soft">
          Gunakan versi terbaru Chrome, Edge, Firefox, atau Safari dengan akselerasi perangkat keras aktif untuk menjelajahi ruang pameran 3D.
        </p>
      </div>
    );
  }

  return (
    <div className={className}>
      <Canvas
        shadows="soft"
        dpr={[1, 2]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onCreated={({ gl, camera }) => {
          applyHybridToneMapping(gl);
          camera.rotation.order = 'YXZ';
          camera.rotation.set(0, LAYOUT_C_SPAWN.yaw, 0);
        }}
        camera={{
          fov: 70,
          near: 0.1,
          far: 250,
          position: [
            LAYOUT_C_SPAWN.position[0],
            LAYOUT_C_SPAWN.position[1],
            LAYOUT_C_SPAWN.position[2],
          ],
        }}
      >
        <HybridLighting />
        {children}
      </Canvas>
    </div>
  );
}

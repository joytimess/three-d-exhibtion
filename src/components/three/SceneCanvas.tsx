'use client';

import React, { useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { STANDING_EYE_HEIGHT } from '@/lib/constants/exhibition';

export interface SceneCanvasProps {
  children?: React.ReactNode;
  className?: string;
}

export function isWebGL2Supported(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (gl === null) {
      return false;
    }
    gl.getExtension?.('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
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
      <div className="flex h-full min-h-[240px] w-full items-center justify-center rounded-xl border border-slate-800 bg-slate-950 text-sm text-slate-400">
        Memeriksa dukungan WebGL 2.0...
      </div>
    );
  }

  if (!webgl2Available) {
    return (
      <div
        role="alert"
        className="flex h-full min-h-[240px] w-full flex-col items-center justify-center rounded-xl border border-amber-500/30 bg-slate-900/90 p-6 text-center"
      >
        <p className="text-base font-semibold text-amber-300">
          Perangkat atau browser Anda belum mendukung WebGL 2.0
        </p>
        <p className="mt-2 max-w-md text-sm text-slate-300">
          Gunakan versi terbaru Chrome, Edge, Firefox, atau Safari dengan akselerasi perangkat keras aktif untuk menjelajahi ruang pameran 3D.
        </p>
      </div>
    );
  }

  return (
    <div className={className}>
      <Canvas
        dpr={[1, 2]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        camera={{
          fov: 70,
          near: 0.1,
          far: 250,
          position: [0, STANDING_EYE_HEIGHT, 4],
        }}
      >
        <color attach="background" args={['#0b0f17']} />
        <ambientLight intensity={0.7} />
        <hemisphereLight args={['#e2e8f0', '#1e293b', 0.6]} />
        {children}
      </Canvas>
    </div>
  );
}

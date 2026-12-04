'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import type { SceneCanvasProps } from './SceneCanvas';

const DynamicSceneCanvas = dynamic(() => import('./SceneCanvas'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[240px] w-full items-center justify-center rounded-xl border border-slate-800 bg-slate-950 text-sm text-slate-400">
      Memuat ruang pameran 3D...
    </div>
  ),
});

export function SceneLoader(props: SceneCanvasProps) {
  return <DynamicSceneCanvas {...props} />;
}

'use client';

import React, { Component, Suspense, useEffect } from 'react';
import { useGLTF, useTexture } from '@react-three/drei';
import type { PreTourItem } from '@/lib/loading/preTour';
import { usePreTourStore } from '@/stores/preTourStore';

interface ProbeBoundaryProps {
  onError: (reason: string) => void;
  children: React.ReactNode;
}

interface ProbeBoundaryState {
  hasError: boolean;
}

class ProbeErrorBoundary extends Component<
  ProbeBoundaryProps,
  ProbeBoundaryState
> {
  state: ProbeBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ProbeBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    this.props.onError(error.message || 'load_failed');
  }

  render(): React.ReactNode {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

function GlbProbe({ id, url }: { id: string; url: string }): null {
  useGLTF(url);
  const markDone = usePreTourStore((s) => s.markDone);

  useEffect(() => {
    markDone(id);
  }, [id, markDone]);

  return null;
}

function TextureProbe({ id, url }: { id: string; url: string }): null {
  useTexture(url);
  const markDone = usePreTourStore((s) => s.markDone);

  useEffect(() => {
    markDone(id);
  }, [id, markDone]);

  return null;
}

export function AssetProbe({ item }: { item: PreTourItem }): React.JSX.Element | null {
  const markFailed = usePreTourStore((s) => s.markFailed);

  if (!item.url) {
    return null;
  }

  const isGlb =
    item.stage === 'building' ||
    item.stage === 'avatars' ||
    item.id.startsWith('model:') ||
    item.url.toLowerCase().endsWith('.glb');

  return (
    <ProbeErrorBoundary onError={(reason) => markFailed(item.id, reason)}>
      <Suspense fallback={null}>
        {isGlb ? (
          <GlbProbe id={item.id} url={item.url} />
        ) : (
          <TextureProbe id={item.id} url={item.url} />
        )}
      </Suspense>
    </ProbeErrorBoundary>
  );
}

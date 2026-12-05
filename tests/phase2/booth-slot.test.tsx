import React from 'react';
import * as THREE from 'three';
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoothWithCategory } from '@/types/database';

const { mockUseGLTF, mockUseGLTFClear, mockDisposeObject3D } = vi.hoisted(() => {
  const cache = new Map<string, { scene: THREE.Group; animations: THREE.AnimationClip[] }>();
  const clear = vi.fn((url?: string) => {
    if (url) {
      cache.delete(url);
    } else {
      cache.clear();
    }
  });
  const useGltf = Object.assign(
    vi.fn((url: string) => {
      let entry = cache.get(url);
      if (!entry) {
        const scene = new THREE.Group();
        scene.add(
          new THREE.Mesh(
            new THREE.BoxGeometry(2, 2, 2),
            new THREE.MeshStandardMaterial()
          )
        );
        entry = { scene, animations: [] };
        cache.set(url, entry);
      }
      return entry;
    }),
    { clear }
  );
  return {
    mockUseGLTF: useGltf,
    mockUseGLTFClear: clear,
    mockDisposeObject3D: vi.fn(),
  };
});

vi.mock('@react-three/drei', () => ({
  useGLTF: mockUseGLTF,
  Text: ({
    children,
    ...props
  }: {
    children?: React.ReactNode;
    [key: string]: unknown;
  }) => React.createElement('div', { 'data-testid': 'drei-text', ...props }, children),
}));

vi.mock('@/lib/three/dispose', async () => {
  const actual = await vi.importActual<typeof import('@/lib/three/dispose')>(
    '@/lib/three/dispose'
  );
  return {
    ...actual,
    disposeObject3D: (...args: Parameters<typeof actual.disposeObject3D>) => {
      mockDisposeObject3D(...args);
      return actual.disposeObject3D(...args);
    },
  };
});

import { BoothErrorBoundary } from '@/components/three/BoothErrorBoundary';
import { BoothSlot } from '@/components/three/BoothSlot';

const SAMPLE_BOOTH: BoothWithCategory = {
  id: 'booth-1',
  owner_id: 'owner-1',
  title: 'Phenakistoscope 1833',
  description: 'Piringan ilusi optik berputar',
  category_id: 'cat-6',
  category: { id: 'cat-6', slug: 'phenakistoscope', name: 'Phenakistoscope' },
  model_url: 'https://example.com/models/phenakistoscope.glb',
  poster_url: 'https://example.com/posters/phenakistoscope.webp',
  interaction_type: 'axis_spin',
  spin_axis: 'z',
  default_rpm: 45,
  max_rpm: 120,
  status: 'published',
  slot_index: 0,
  created_at: '2026-12-04T00:00:00Z',
  updated_at: '2026-12-04T00:00:00Z',
};

function BrokenModelLoader(): React.JSX.Element {
  throw new Error('404 GLB');
}

describe('Task 5: BoothSlot Sliding Window & BoothErrorBoundary', () => {
  beforeEach(() => {
    mockUseGLTF.mockClear();
    mockUseGLTFClear.mockClear();
    mockDisposeObject3D.mockClear();
  });

  it('catches GLB load errors in BoothErrorBoundary and renders title fallback without crashing root', () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    const { getByText } = render(
      <BoothErrorBoundary
        boothTitle={SAMPLE_BOOTH.title}
        boothDescription={SAMPLE_BOOTH.description}
      >
        <BrokenModelLoader />
      </BoothErrorBoundary>
    );

    expect(getByText(/Phenakistoscope 1833/i)).toBeTruthy();
    consoleErrorSpy.mockRestore();
  });

  it('renders a lightweight placeholder at d = 2 without calling useGLTF', () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    const { container } = render(
      <BoothSlot
        booth={SAMPLE_BOOTH}
        cameraSegment={2}
        onSelectPoster={vi.fn()}
        onSelectModel={vi.fn()}
      />
    );

    expect(mockUseGLTF).not.toHaveBeenCalled();
    expect(container.querySelector('[name="Booth_Placeholder"]')).not.toBeNull();
    consoleErrorSpy.mockRestore();
  });

  it('disposes GPU resources, clears useGLTF cache, and returns null when transitioning from d = 0 to d = 3', () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    const { rerender, container } = render(
      <BoothSlot
        booth={SAMPLE_BOOTH}
        cameraSegment={0}
        onSelectPoster={vi.fn()}
        onSelectModel={vi.fn()}
      />
    );

    expect(mockUseGLTF).toHaveBeenCalledWith(SAMPLE_BOOTH.model_url);

    rerender(
      <BoothSlot
        booth={SAMPLE_BOOTH}
        cameraSegment={3}
        onSelectPoster={vi.fn()}
        onSelectModel={vi.fn()}
      />
    );

    expect(mockDisposeObject3D).toHaveBeenCalledTimes(1);
    expect(mockUseGLTFClear).toHaveBeenCalledWith(SAMPLE_BOOTH.model_url);
    expect(container.innerHTML).toBe('');
    consoleErrorSpy.mockRestore();
  });
});

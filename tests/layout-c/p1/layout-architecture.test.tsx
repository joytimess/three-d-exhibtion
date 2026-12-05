import React from 'react';
import { act, render } from '@testing-library/react';
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HERO_MODEL_URL, MUSEUM_LAYOUT_URL } from '@/lib/constants/exhibition';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import { makeLayoutCFixture } from '../helpers/layoutFixture';

const { useGLTFMock } = vi.hoisted(() => ({
  useGLTFMock: vi.fn(),
}));

vi.mock('@react-three/drei', () => ({
  useGLTF: Object.assign(useGLTFMock, {
    preload: vi.fn(),
    clear: vi.fn(),
  }),
}));

// KioskMapBlink calls useFrame, which needs a Canvas. Outside one it is a no-op here.
vi.mock('@react-three/fiber', () => ({
  useFrame: () => {},
}));

import { LayoutCArchitecture } from '@/components/three/LayoutCArchitecture';

function materialOf(obj: THREE.Object3D): THREE.MeshStandardMaterial {
  return (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
}

/** `useGLTF.clear` is attached to the mock by the vi.mock factory above. */
function gltfClearMock(): ReturnType<typeof vi.fn> {
  return (useGLTFMock as unknown as { clear: ReturnType<typeof vi.fn> }).clear;
}

/** Mirrors ExhibitionExperience: subscribes to the registry and renders the architecture under Suspense. */
function LayoutArchitectureHost(): React.JSX.Element {
  const registry = useExhibitionStore((s) => s.layoutRegistry);
  return (
    <div data-registry={registry ? 'set' : 'none'}>
      <React.Suspense fallback={null}>
        <LayoutCArchitecture />
      </React.Suspense>
    </div>
  );
}

describe('LayoutCArchitecture: registry publishing', () => {
  beforeEach(() => {
    useGLTFMock.mockReset();
    gltfClearMock().mockClear();
    useExhibitionStore.setState({
      layoutRegistry: null,
      layoutContractMissing: [],
    });
  });

  it('loads only museum_layout_c', () => {
    useGLTFMock.mockImplementation(() => ({ scene: makeLayoutCFixture() }));
    render(React.createElement(LayoutCArchitecture));

    expect(useGLTFMock).toHaveBeenCalled();
    for (const call of useGLTFMock.mock.calls) {
      expect(call[0]).toBe(MUSEUM_LAYOUT_URL);
    }
    expect(useGLTFMock).not.toHaveBeenCalledWith(HERO_MODEL_URL);
  });

  it('publishes registry', () => {
    useGLTFMock.mockImplementation(() => ({ scene: makeLayoutCFixture() }));
    render(React.createElement(LayoutCArchitecture));

    const state = useExhibitionStore.getState();
    expect(state.layoutRegistry?.slotModels).toHaveLength(32);
    expect(state.layoutContractMissing).toEqual([]);
  });

  it('keeps helper meshes raycastable', () => {
    useGLTFMock.mockImplementation(() => ({ scene: makeLayoutCFixture() }));
    render(React.createElement(LayoutCArchitecture));
    const registry = useExhibitionStore.getState().layoutRegistry;
    expect(registry).not.toBeNull();

    for (const mesh of [
      registry!.colliderWall,
      registry!.navFloor,
      registry!.hero.collider,
    ]) {
      expect(mesh.visible).toBe(true);
      expect(materialOf(mesh).colorWrite).toBe(false);
    }
  });

  it('tags hero collider', () => {
    useGLTFMock.mockImplementation(() => ({ scene: makeLayoutCFixture() }));
    render(React.createElement(LayoutCArchitecture));

    const registry = useExhibitionStore.getState().layoutRegistry;
    expect(registry?.hero.collider.userData.interactable).toBe('hero');
  });

  it('renders and records missing nodes', () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    const scene = makeLayoutCFixture({ omit: ['Nav_Floor'] });
    useGLTFMock.mockReturnValue({ scene });

    const { rerender } = render(React.createElement(LayoutCArchitecture));
    rerender(React.createElement(LayoutCArchitecture));

    const state = useExhibitionStore.getState();
    expect(state.layoutContractMissing).toEqual(['Nav_Floor']);
    expect(state.layoutRegistry).toBeNull();
    const contractErrors = consoleErrorSpy.mock.calls.filter((args) =>
      String(args[0]).includes('Nav_Floor')
    );
    expect(contractErrors).toHaveLength(1);
    consoleErrorSpy.mockRestore();
  });

  it('disposes on unmount', () => {
    useGLTFMock.mockImplementation(() => ({ scene: makeLayoutCFixture() }));
    const { unmount } = render(React.createElement(LayoutCArchitecture));
    unmount();

    expect(useExhibitionStore.getState().layoutRegistry).toBeNull();
    expect(gltfClearMock()).toHaveBeenCalledWith(MUSEUM_LAYOUT_URL);
  });

  it('does not re-read the GLB after its cache was cleared while still mounted (StrictMode + parent re-render)', () => {
    const scene = makeLayoutCFixture();
    let cacheCleared = false;
    // Mirrors drei: a read after the cache entry was cleared suspends, and the real loader reloads the GLB.
    useGLTFMock.mockImplementation(() => {
      if (cacheCleared) throw new Promise(() => {});
      return { scene };
    });
    gltfClearMock().mockImplementation(() => {
      cacheCleared = true;
    });

    try {
      const { container } = render(
        React.createElement(
          React.StrictMode,
          null,
          React.createElement(LayoutArchitectureHost)
        )
      );
      // Precondition: StrictMode's simulated unmount ran the cleanup that clears the cache.
      expect(gltfClearMock()).toHaveBeenCalled();

      // The parent (ExhibitionExperience) re-renders when the registry changes.
      act(() => {
        useExhibitionStore.getState().setLayoutRegistry(null);
      });

      // A suspended update hides the existing subtree (display:none), it does not remove it.
      const root = container.querySelector<HTMLElement>(
        'group[name="Museum_Layout_C_Root"]'
      );
      expect(root).not.toBeNull();
      expect(root?.style.display).not.toBe('none');
    } finally {
      gltfClearMock().mockReset();
    }
  });
});

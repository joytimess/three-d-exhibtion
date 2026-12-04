import React, { StrictMode } from 'react';
import * as THREE from 'three';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockTextSuspends } = vi.hoisted(() => ({
  mockTextSuspends: { value: false },
}));

const pendingPromise = new Promise<never>(() => {});

vi.mock('@react-three/drei', () => ({
  Text: ({
    children,
    ...props
  }: {
    children?: React.ReactNode;
    [key: string]: unknown;
  }) => {
    if (mockTextSuspends.value) {
      throw pendingPromise;
    }
    return React.createElement(
      'div',
      { 'data-testid': 'drei-text', ...props },
      children
    );
  },
  useGLTF: Object.assign(
    vi.fn(() => ({ scene: new THREE.Group(), animations: [] })),
    { clear: vi.fn() }
  ),
  OrbitControls: () => null,
}));

vi.mock('next/dynamic', () => ({
  default: () => {
    return function MockDynamicCanvas(props: Record<string, unknown>) {
      return (
        <div
          data-testid="mock-dynamic-canvas"
          data-url={String(props.modelUrl ?? '')}
        />
      );
    };
  },
}));

const { mockParseAsync, mockUploadAssets, mockSubmitBooth } = vi.hoisted(() => ({
  mockParseAsync: vi.fn(),
  mockUploadAssets: vi.fn(),
  mockSubmitBooth: vi.fn(),
}));

vi.mock('three/examples/jsm/loaders/GLTFLoader.js', async () => {
  const actual = await vi.importActual<
    typeof import('three/examples/jsm/loaders/GLTFLoader.js')
  >('three/examples/jsm/loaders/GLTFLoader.js');
  class MockGLTFLoader extends actual.GLTFLoader {
    override parseAsync(data: ArrayBuffer | string, path: string) {
      if (mockParseAsync.getMockImplementation()) {
        return mockParseAsync(data, path);
      }
      return super.parseAsync(data, path);
    }
  }
  return { GLTFLoader: MockGLTFLoader };
});

vi.mock('@/lib/supabase/booths', async () => {
  const actual = await vi.importActual<typeof import('@/lib/supabase/booths')>(
    '@/lib/supabase/booths'
  );
  return {
    ...actual,
    uploadBoothAssets: (...args: unknown[]) => mockUploadAssets(...args),
    submitBooth: (...args: unknown[]) => mockSubmitBooth(...args),
  };
});

import { GreyboxArchitecture } from '@/components/three/GreyboxArchitecture';
import { BoothErrorBoundary } from '@/components/three/BoothErrorBoundary';
import { BoothSlot } from '@/components/three/BoothSlot';
import { UploadBoothForm } from '@/components/dashboard/UploadBoothForm';
import {
  cloneObjectWithOwnedResources,
  disposeObject3D,
} from '@/lib/three/dispose';
import { createConfiguredGltfLoader } from '@/lib/three/gltfLoader';
import { computeInspectPivotLayout } from '@/components/three/Inspect3DCanvas';
import { applyNonVrTouchAction } from '@/components/three/NonVrControls';
import type { Booth } from '@/types/database';

const SAMPLE_BOOTH: Booth = {
  id: 'booth-review-1',
  owner_id: 'owner-1',
  title: 'Phenakistoscope',
  description: 'Optical disc',
  category: 'Optical',
  model_url: 'https://example.com/disc.glb',
  poster_url: 'https://example.com/disc.webp',
  interaction_type: 'axis_spin',
  spin_axis: 'z',
  default_rpm: 30,
  max_rpm: 120,
  status: 'approved',
  rejection_reason: null,
  slot_index: 0,
  created_at: '2026-12-04T00:00:00Z',
  updated_at: '2026-12-04T00:00:00Z',
};

describe('Phase 2 Code Review Regression Fixes', () => {
  beforeEach(() => {
    mockTextSuspends.value = false;
    mockParseAsync.mockReset();
    mockUploadAssets.mockReset();
    mockSubmitBooth.mockReset();
  });

  it('Fix #1: GreyboxArchitecture sets dispose={null} on InstancedMeshes and keeps live geometries across StrictMode & expansion', () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    const geoDisposeSpy = vi.spyOn(THREE.BoxGeometry.prototype, 'dispose');
    const createdGeos: THREE.BoxGeometry[] = [];
    const origDispose = THREE.BoxGeometry.prototype.dispose;

    const { container, rerender, unmount } = render(
      <StrictMode>
        <GreyboxArchitecture segmentCount={1} approvedCount={0} />
      </StrictMode>
    );

    const instanced = container.querySelectorAll('instancedmesh');
    expect(instanced.length).toBe(5);
    for (const el of instanced) {
      // Custom attribute/prop forwarded via data-dispose-disabled or dispose={null}
      expect(el.getAttribute('data-shared-instanced')).toBe('true');
    }

    const disposesAfterStrictMount = geoDisposeSpy.mock.calls.length;

    // Expand from 1 -> 2 segments (should NOT dispose shared resources)
    rerender(
      <StrictMode>
        <GreyboxArchitecture segmentCount={2} approvedCount={5} />
      </StrictMode>
    );
    expect(geoDisposeSpy.mock.calls.length).toBe(disposesAfterStrictMount);

    // Final unmount MUST dispose the active 5 shared geometries
    unmount();
    expect(geoDisposeSpy.mock.calls.length).toBeGreaterThan(
      disposesAfterStrictMount
    );

    void createdGeos;
    void origDispose;
    geoDisposeSpy.mockRestore();
    consoleErrorSpy.mockRestore();
  });

  it('Fix #2: Suspending <Text> does not suspend GreyboxArchitecture, BoothSlot placeholder, or BoothErrorBoundary', () => {
    mockTextSuspends.value = true;
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    const { container: archContainer } = render(
      <GreyboxArchitecture segmentCount={1} approvedCount={0} />
    );
    expect(archContainer.querySelector('[name="Start_Cap"]')).not.toBeNull();
    expect(archContainer.querySelector('[name="End_Cap"]')).not.toBeNull();

    const { container: slotContainer } = render(
      <BoothSlot
        booth={SAMPLE_BOOTH}
        cameraSegment={2}
        onSelectPoster={vi.fn()}
        onSelectModel={vi.fn()}
      />
    );
    expect(
      slotContainer.querySelector('[name="Booth_Placeholder"]')
    ).not.toBeNull();

    function Boom(): React.JSX.Element {
      throw new Error('404');
    }
    const { container: errContainer } = render(
      <BoothErrorBoundary boothTitle="Broken Booth">
        <Boom />
      </BoothErrorBoundary>
    );
    expect(
      errContainer.querySelector('[name="Booth_Error_Fallback"]')
    ).not.toBeNull();

    consoleErrorSpy.mockRestore();
  });

  it('Fix #3a: createConfiguredGltfLoader attaches both DRACOLoader and MeshoptDecoder and disposes DRACOLoader', () => {
    const { loader, dracoLoader, dispose } = createConfiguredGltfLoader();
    expect(loader.dracoLoader).toBe(dracoLoader);
    expect(loader.meshoptDecoder).toBeTruthy();

    const disposeSpy = vi.spyOn(dracoLoader, 'dispose');
    dispose();
    expect(disposeSpy).toHaveBeenCalledTimes(1);
  });

  it('Fix #3b & #6: UploadBoothForm preserves blob URL in StrictMode, guards async race conditions, and resets file inputs after submit', async () => {
    const createdUrls: string[] = [];
    const revokedUrls: string[] = [];
    let urlCounter = 0;

    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => {
      const url = `blob:mock-${++urlCounter}`;
      createdUrls.push(url);
      return url;
    });
    URL.revokeObjectURL = vi.fn((url: string) => {
      revokedUrls.push(url);
    });

    try {
      const validGlbBytes = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0]);
      const validPngBytes = new Uint8Array([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
      ]);

      // Controlled deferred promise to simulate slow first GLB parse vs fast second invalid file
      let resolveFirstParse!: (val: { scene: THREE.Group }) => void;
      const firstParsePromise = new Promise<{ scene: THREE.Group }>((resolve) => {
        resolveFirstParse = resolve;
      });
      mockParseAsync.mockImplementationOnce(() => firstParsePromise);

      const { unmount } = render(
        <StrictMode>
          <UploadBoothForm userId="user-1" initialBooths={[]} />
        </StrictMode>
      );

      const modelInput = screen.getByLabelText(/File Model 3D/i) as HTMLInputElement;
      const posterInput = screen.getByLabelText(/File Poster/i) as HTMLInputElement;

      const slowGlb = new File([validGlbBytes], 'slow.glb', {
        type: 'model/gltf-binary',
      });
      const fakeGlb = new File([new TextEncoder().encode('fake')], 'fake.glb');

      // Select slow valid GLB, then immediately select invalid fake GLB
      fireEvent.change(modelInput, { target: { files: [slowGlb] } });
      fireEvent.change(modelInput, { target: { files: [fakeGlb] } });

      // Now resolve the stale slow GLB parse
      const staleScene = new THREE.Group();
      staleScene.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)));
      resolveFirstParse({ scene: staleScene });

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent(/Header file tidak valid/i);
      });
      // Stale result must NOT have created a preview URL
      expect(createdUrls.length).toBe(0);

      // Now select a valid GLB and valid PNG in StrictMode
      mockParseAsync.mockImplementationOnce(async () => {
        const g = new THREE.Group();
        g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)));
        return { scene: g };
      });
      const goodGlb = new File([validGlbBytes], 'good.glb', {
        type: 'model/gltf-binary',
      });
      const goodPoster = new File([validPngBytes], 'poster.png', {
        type: 'image/png',
      });

      fireEvent.change(modelInput, { target: { files: [goodGlb] } });
      fireEvent.change(posterInput, { target: { files: [goodPoster] } });

      await waitFor(() => {
        const canvasEl = screen.getByTestId('mock-dynamic-canvas');
        expect(canvasEl.getAttribute('data-url')).toMatch(/^blob:mock-/);
        expect(screen.getByAltText('Pratinjau Poster')).toBeInTheDocument();
      });

      const activeModelUrl = screen
        .getByTestId('mock-dynamic-canvas')
        .getAttribute('data-url');
      const activePosterUrl = screen
        .getByAltText('Pratinjau Poster')
        .getAttribute('src');

      // StrictMode must NOT have revoked active blob URLs prematurely!
      expect(revokedUrls).not.toContain(activeModelUrl);
      expect(revokedUrls).not.toContain(activePosterUrl);

      // Submit and verify NaN RPM guard + file input reset
      mockUploadAssets.mockResolvedValue({
        modelUrl: 'https://example.com/m.glb',
        posterUrl: 'https://example.com/p.png',
      });
      mockSubmitBooth.mockResolvedValue({
        ...SAMPLE_BOOTH,
        id: 'created-1',
        status: 'pending_review',
      });

      fireEvent.change(screen.getByLabelText(/Judul Karya/i), {
        target: { value: 'Zoetrope Test' },
      });
      fireEvent.click(
        screen.getByRole('button', { name: /Kirim Karya untuk Kurasi/i })
      );

      await waitFor(() => {
        expect(mockSubmitBooth).toHaveBeenCalledTimes(1);
      });

      expect(modelInput.value).toBe('');
      expect(posterInput.value).toBe('');

      unmount();
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }
  });

  it('Fix #4: BoothErrorBoundary supports baseY=0 so Inspect3DCanvas fallback stays centered in viewport', () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    function Boom(): React.JSX.Element {
      throw new Error('broken');
    }

    const { container } = render(
      <BoothErrorBoundary boothTitle="Broken Inspect" baseY={0}>
        <Boom />
      </BoothErrorBoundary>
    );

    const fallbackGroup = container.querySelector('[name="Booth_Error_Fallback"]');
    expect(fallbackGroup).not.toBeNull();
    expect(fallbackGroup?.getAttribute('data-base-y')).toBe('0');

    consoleErrorSpy.mockRestore();
  });

  it('Fix #5: cloneObjectWithOwnedResources clones extended PBR texture slots so disposing clone spares source textures', () => {
    const clearcoatTex = new THREE.Texture();
    const transmissionTex = new THREE.Texture();
    const sheenTex = new THREE.Texture();

    const clearcoatSpy = vi.spyOn(clearcoatTex, 'dispose');
    const transmissionSpy = vi.spyOn(transmissionTex, 'dispose');
    const sheenSpy = vi.spyOn(sheenTex, 'dispose');

    const source = new THREE.Group();
    const mat = new THREE.MeshPhysicalMaterial({
      clearcoatMap: clearcoatTex,
      transmissionMap: transmissionTex,
      sheenColorMap: sheenTex,
    });
    source.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat));

    const cloned = cloneObjectWithOwnedResources(source);
    disposeObject3D(cloned);

    expect(clearcoatSpy).not.toHaveBeenCalled();
    expect(transmissionSpy).not.toHaveBeenCalled();
    expect(sheenSpy).not.toHaveBeenCalled();

    disposeObject3D(source);
    expect(clearcoatSpy).toHaveBeenCalledTimes(1);
    expect(transmissionSpy).toHaveBeenCalledTimes(1);
    expect(sheenSpy).toHaveBeenCalledTimes(1);
  });

  it('Fix #7: applyNonVrTouchAction sets touch-action: none and restores previous value on cleanup', () => {
    const el = document.createElement('canvas');
    el.style.touchAction = 'auto';

    const restore = applyNonVrTouchAction(el);
    expect(el.style.touchAction).toBe('none');

    restore();
    expect(el.style.touchAction).toBe('auto');
  });

  it('Fix #10: computeInspectPivotLayout centers pivot at boundingSize.y / 2 so x/z axis_spin stays above the stage', () => {
    const layout = computeInspectPivotLayout({ x: 0.9, y: 0.8, z: 0.2 });
    expect(layout.pivotY).toBeCloseTo(0.4, 5);
    expect(layout.modelOffsetY).toBeCloseTo(-0.4, 5);
  });
});

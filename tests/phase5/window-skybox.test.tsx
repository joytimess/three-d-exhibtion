import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { act, render } from '@testing-library/react';
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as disposeModule from '@/lib/three/dispose';

const { frameCallbacks, loadCallbacks } = vi.hoisted(() => ({
  frameCallbacks: [] as Array<(state: { camera: THREE.Camera }, dt: number) => void>,
  loadCallbacks: [] as Array<{
    url: string;
    onLoad?: (tex: THREE.Texture) => void;
    onError?: (err: unknown) => void;
  }>,
}));

vi.mock('@react-three/fiber', () => ({
  useFrame: (cb: (state: { camera: THREE.Camera }, dt: number) => void) => {
    frameCallbacks.push(cb);
  },
}));

import {
  DEFAULT_SKYBOX_URL,
  WindowSkybox,
} from '@/components/three/WindowSkybox';

describe('Phase 5 Task 3: WindowSkybox 360 WebP & GPU dispose (FR-014)', () => {
  beforeEach(() => {
    frameCallbacks.length = 0;
    loadCallbacks.length = 0;
    vi.restoreAllMocks();
  });

  it('ships public/textures/skybox-360.webp as a valid non-empty WebP asset', () => {
    expect(DEFAULT_SKYBOX_URL).toBe('/textures/skybox-360.webp');
    const filePath = path.resolve(process.cwd(), 'public/textures/skybox-360.webp');
    expect(fs.existsSync(filePath)).toBe(true);
    const buf = fs.readFileSync(filePath);
    expect(buf.length).toBeGreaterThan(1024);
    // RIFF....WEBP magic header
    expect(buf.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(buf.subarray(8, 12).toString('ascii')).toBe('WEBP');
  });

  it('loads equirectangular WebP with SRGBColorSpace and calls disposeTexture on unmount (Review Focus #4)', () => {
    const loadSpy = vi
      .spyOn(THREE.TextureLoader.prototype, 'load')
      .mockImplementation((url, onLoad, _onProgress, onError) => {
        const tex = new THREE.Texture();
        loadCallbacks.push({ url, onLoad, onError });
        onLoad?.(tex);
        return tex;
      });
    const disposeTexSpy = vi.spyOn(disposeModule, 'disposeTexture');

    const { container, unmount } = render(React.createElement(WindowSkybox));

    expect(loadSpy).toHaveBeenCalledTimes(1);
    expect(loadCallbacks[0].url).toBe(DEFAULT_SKYBOX_URL);

    const mesh = container.querySelector('[name="Window_Skybox_360"]');
    expect(mesh).not.toBeNull();

    // Verify loaded texture has SRGBColorSpace before unmount
    const loadedTex = loadSpy.mock.results[0].value as THREE.Texture;
    expect(loadedTex.colorSpace).toBe(THREE.SRGBColorSpace);

    unmount();

    expect(disposeTexSpy).toHaveBeenCalledWith(loadedTex);
  });

  it('disposes late-resolving skybox texture if unmounted before load completes', () => {
    let pendingOnLoad: ((tex: THREE.Texture) => void) | undefined;
    vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(
      (_url, onLoad) => {
        pendingOnLoad = onLoad;
        return new THREE.Texture();
      }
    );
    const disposeTexSpy = vi.spyOn(disposeModule, 'disposeTexture');

    const { unmount } = render(
      React.createElement(WindowSkybox, { textureUrl: '/textures/custom.webp' })
    );

    unmount();

    const lateTex = new THREE.Texture();
    act(() => {
      pendingOnLoad?.(lateTex);
    });

    expect(disposeTexSpy).toHaveBeenCalledWith(lateTex);
  });
});

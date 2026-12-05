import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { render } from '@testing-library/react';
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createClearDaySkyMaterial } from '@/lib/three/clearDaySky';

const { frameCallbacks } = vi.hoisted(() => ({
  frameCallbacks: [] as Array<(state: { camera: THREE.Camera }, dt: number) => void>,
}));

vi.mock('@react-three/fiber', () => ({
  useFrame: (cb: (state: { camera: THREE.Camera }, dt: number) => void) => {
    frameCallbacks.push(cb);
  },
}));

import { WindowSkybox } from '@/components/three/WindowSkybox';

// Layout C FR-01: the 360 WebP skybox was replaced by a procedural clear-day
// sky (Plan 01 Task 5). These cases replace the old texture-loading assertions.
describe('Layout C: WindowSkybox procedural clear-day sky (replaces 360 WebP)', () => {
  beforeEach(() => {
    frameCallbacks.length = 0;
    vi.restoreAllMocks();
  });

  it('renders without props and never loads a texture', () => {
    const loadSpy = vi.spyOn(THREE.TextureLoader.prototype, 'load');
    const { container, unmount } = render(React.createElement(WindowSkybox));

    expect(loadSpy).not.toHaveBeenCalled();
    expect(
      container.querySelector('[name="Window_Skybox_ClearDay"]')
    ).not.toBeNull();
    unmount();
  });

  it('material is vertex-colored, untoned, BackSide and does not write depth', () => {
    const material = createClearDaySkyMaterial();
    expect(material.vertexColors).toBe(true);
    expect(material.toneMapped).toBe(false);
    expect(material.side).toBe(THREE.BackSide);
    expect(material.depthWrite).toBe(false);
    material.dispose();
  });

  it('disposes geometry and material on unmount', () => {
    const geometryDispose = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose');
    const materialDispose = vi.spyOn(THREE.Material.prototype, 'dispose');
    const { unmount } = render(React.createElement(WindowSkybox));

    unmount();

    expect(geometryDispose).toHaveBeenCalled();
    expect(materialDispose).toHaveBeenCalled();
  });

  it('ships no night mode in the component source', () => {
    const src = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/three/WindowSkybox.tsx'),
      'utf8'
    );
    expect(src).not.toMatch(/night|malam/i);
  });

  it('keeps the old 360 WebP asset out of the code path', () => {
    const src = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/three/WindowSkybox.tsx'),
      'utf8'
    );
    expect(src).not.toMatch(/skybox-360|TextureLoader/);
  });
});

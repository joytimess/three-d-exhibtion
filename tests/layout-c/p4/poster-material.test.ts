import React from 'react';
import * as THREE from 'three';
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyPosterTexture,
  computeCoverUvTransform,
  configurePosterTexture,
  POSTER_FRAME_ASPECT,
} from '@/lib/three/posterMaterial';
import type { BoothWithCategory } from '@/types/database';
import type { SlotAnchor } from '@/lib/three/layoutC';

vi.mock('@react-three/drei', () => ({
  useGLTF: Object.assign(vi.fn(), { clear: vi.fn() }),
}));

import { BoothSlot } from '@/components/three/BoothSlot';

const FRAME = 1.1 / 1.55;

function canvasMesh(shared: THREE.MeshStandardMaterial): THREE.Mesh {
  return new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.55), shared);
}

function sharedCanvas(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ name: 'MAT_Poster_Canvas' });
}

describe('Plan-04 Task 4: poster material on Slot_Poster meshes', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('crops a landscape image to the centre of the frame', () => {
    const { repeat, offset } = computeCoverUvTransform(16 / 9, FRAME);
    expect(repeat[1]).toBe(1);
    expect(repeat[0]).toBeCloseTo((1.1 / 1.55) / (16 / 9), 6);
    expect(offset[0]).toBeCloseTo((1 - repeat[0]) / 2, 6);
    expect(offset[1]).toBe(0);
  });

  it('crops a portrait image to the centre of the frame', () => {
    const { repeat, offset } = computeCoverUvTransform(0.5, FRAME);
    expect(repeat[0]).toBe(1);
    expect(repeat[1]).toBeCloseTo(0.5 / (1.1 / 1.55), 6);
    expect(offset[1]).toBeCloseTo((1 - repeat[1]) / 2, 6);
    expect(offset[0]).toBe(0);
  });

  it('applies no crop when the image already matches the frame aspect', () => {
    const { repeat, offset } = computeCoverUvTransform(1.1 / 1.55, 1.1 / 1.55);
    expect(repeat).toEqual([1, 1]);
    expect(offset).toEqual([0, 0]);
  });

  it('falls back to the full image for an invalid aspect', () => {
    expect(computeCoverUvTransform(0, FRAME)).toEqual({ repeat: [1, 1], offset: [0, 0] });
    expect(computeCoverUvTransform(Number.NaN, FRAME)).toEqual({ repeat: [1, 1], offset: [0, 0] });
  });

  it('configures the texture as sRGB, unflipped, clamped, with the cover transform', () => {
    const tex = new THREE.Texture();
    const version = tex.version;

    configurePosterTexture(tex, 16 / 9);

    expect(tex.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(tex.flipY).toBe(false);
    expect(tex.wrapS).toBe(THREE.ClampToEdgeWrapping);
    expect(tex.wrapT).toBe(THREE.ClampToEdgeWrapping);
    expect(tex.repeat.x).toBeCloseTo((1.1 / 1.55) / (16 / 9), 6);
    expect(tex.repeat.y).toBe(1);
    expect(tex.version).toBeGreaterThan(version);
    expect(POSTER_FRAME_ASPECT).toBeCloseTo(1.1 / 1.55, 9);
  });

  it('does not leak the poster into sibling posters that share the canvas material', () => {
    const shared = sharedCanvas();
    const meshA = canvasMesh(shared);
    const meshB = canvasMesh(shared);
    const tex = new THREE.Texture();

    applyPosterTexture(meshA, tex, 'b1');

    expect(meshA.material).not.toBe(shared);
    expect(meshB.material).toBe(shared);
    expect((meshB.material as THREE.MeshStandardMaterial).map).toBeNull();
  });

  it('restores the canvas material, clears the tags, and disposes only the clone', () => {
    const shared = sharedCanvas();
    const normal = new THREE.Texture();
    shared.normalMap = normal;
    const normalDispose = vi.spyOn(normal, 'dispose');
    const meshA = canvasMesh(shared);
    const tex = new THREE.Texture();
    const texDispose = vi.spyOn(tex, 'dispose');

    const restore = applyPosterTexture(meshA, tex, 'b1');
    expect(meshA.userData.interactable).toBe('poster');
    expect(meshA.userData.boothId).toBe('b1');
    const clone = meshA.material as THREE.Material;
    const cloneDispose = vi.spyOn(clone, 'dispose');

    restore();

    expect(cloneDispose).toHaveBeenCalledTimes(1);
    expect(meshA.material).toBe(shared);
    expect(meshA.userData.interactable).toBeUndefined();
    expect(meshA.userData.boothId).toBeUndefined();
    expect(texDispose).not.toHaveBeenCalled();
    expect(normalDispose).not.toHaveBeenCalled();
  });

  it('keeps the canvas material when the poster image fails to load', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(
      (_url: string, _onLoad?: unknown, _onProgress?: unknown, onError?: unknown) => {
        (onError as (e: unknown) => void)(new Error('404'));
        return new THREE.Texture();
      }
    );
    const shared = sharedCanvas();
    const mesh = canvasMesh(shared);
    const booth = {
      id: 'b-fail',
      title: 'Karya gagal',
      description: '',
      model_url: 'https://example.test/models/fail.glb',
      poster_url: 'https://example.test/posters/fail-404.webp',
    } as BoothWithCategory;
    const anchor: SlotAnchor = {
      slotIndex: 0,
      position: [0, 1, 0],
      yaw: 0,
      posterPosition: [0, 2.2, -1],
      posterYaw: 0,
    };

    render(
      React.createElement(BoothSlot, {
        booth,
        slotIndex: 0,
        anchor,
        posterMesh: mesh,
        zone: 'placeholder',
      })
    );

    expect(mesh.material).toBe(shared);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('applies the cover-cropped poster to the mesh once the image loads', () => {
    vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(
      (_url: string, onLoad?: unknown) => {
        const tex = new THREE.Texture();
        tex.image = { width: 1600, height: 900 } as unknown as HTMLImageElement;
        (onLoad as (t: THREE.Texture) => void)(tex);
        return tex;
      }
    );
    const shared = sharedCanvas();
    const mesh = canvasMesh(shared);
    const booth = {
      id: 'b-ok',
      title: 'Karya ok',
      description: '',
      model_url: 'https://example.test/models/ok.glb',
      poster_url: 'https://example.test/posters/ok-landscape.webp',
    } as BoothWithCategory;
    const anchor: SlotAnchor = {
      slotIndex: 0,
      position: [0, 1, 0],
      yaw: 0,
      posterPosition: [0, 2.2, -1],
      posterYaw: 0,
    };

    render(
      React.createElement(BoothSlot, {
        booth,
        slotIndex: 0,
        anchor,
        posterMesh: mesh,
        zone: 'placeholder',
      })
    );

    const material = mesh.material as THREE.MeshStandardMaterial;
    expect(material).not.toBe(shared);
    expect(material.map).not.toBeNull();
    expect(material.map?.repeat.x).toBeCloseTo((1.1 / 1.55) / (1600 / 900), 6);
    expect(material.map?.colorSpace).toBe(THREE.SRGBColorSpace);
  });
});

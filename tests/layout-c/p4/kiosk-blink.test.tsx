import React from 'react';
import * as THREE from 'three';
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KIOSK_MAP_TEXTURE_URLS } from '@/lib/constants/exhibition';
import {
  configureKioskTexture,
  createBlinkClock,
  KIOSK_BLINK_INTERVAL_S,
  KIOSK_EMISSIVE_INTENSITY,
} from '@/lib/three/kioskBlink';

const frames = vi.hoisted(() => ({
  cb: null as null | ((state: unknown, delta: number) => void),
}));

vi.mock('@react-three/fiber', () => ({
  useFrame: (cb: (state: unknown, delta: number) => void) => {
    frames.cb = cb;
  },
}));

import { KioskMapBlink } from '@/components/three/KioskMapBlink';

const FRAME_A = KIOSK_MAP_TEXTURE_URLS.frameA;
const FRAME_B = KIOSK_MAP_TEXTURE_URLS.frameB;
const EMISSIVE = KIOSK_MAP_TEXTURE_URLS.emissive;

/** Each loader call returns a fresh texture, kept by URL so tests can name them. */
function mockLoader(only?: readonly string[]): Map<string, THREE.Texture> {
  const made = new Map<string, THREE.Texture>();
  vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(
    (url: string, onLoad?: unknown) => {
      const tex = new THREE.Texture();
      made.set(url, tex);
      if (!only || only.includes(url)) {
        (onLoad as (t: THREE.Texture) => void)(tex);
      }
      return tex;
    }
  );
  return made;
}

function tick(times: number, delta = 0.1): void {
  for (let i = 0; i < times; i += 1) {
    frames.cb?.({}, delta);
  }
}

describe('Plan-04 Task 6: kiosk map blink', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    frames.cb = null;
  });

  it('keeps the blink interval at 0.7 s and the emissive intensity at 0.7', () => {
    expect(KIOSK_BLINK_INTERVAL_S).toBe(0.7);
    expect(KIOSK_EMISSIVE_INTENSITY).toBe(0.7);
  });

  it('blink clock: six 0.1 s steps keep frame 0, the seventh flips to frame 1', () => {
    const clock = createBlinkClock();
    for (let i = 0; i < 6; i += 1) {
      expect(clock.advance(0.1)).toBe(false);
    }
    expect(clock.frame).toBe(0);

    expect(clock.advance(0.1)).toBe(true);
    expect(clock.frame).toBe(1);

    for (let i = 0; i < 6; i += 1) {
      clock.advance(0.1);
    }
    expect(clock.advance(0.1)).toBe(true);
    expect(clock.frame).toBe(0);
  });

  it('blink clock: NaN and negative deltas change nothing', () => {
    const clock = createBlinkClock();
    for (let i = 0; i < 6; i += 1) {
      clock.advance(0.1);
    }
    expect(clock.advance(Number.NaN)).toBe(false);
    expect(clock.advance(-1)).toBe(false);
    // The accumulator is unchanged, so the next 0.1 s step still flips the frame.
    expect(clock.advance(0.1)).toBe(true);
    expect(clock.frame).toBe(1);
  });

  it('configures each kiosk texture: flipY off, sRGB', () => {
    const tex = new THREE.Texture();
    const version = tex.version;

    configureKioskTexture(tex);

    expect(tex.flipY).toBe(false);
    expect(tex.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(tex.version).toBeGreaterThan(version);
  });

  it('initialises the material once: frame A, emissive map, white emissive at 0.7', () => {
    const made = mockLoader();
    const material = new THREE.MeshStandardMaterial();
    const versionBefore = material.version;

    render(<KioskMapBlink material={material} />);

    expect(material.map).toBe(made.get(FRAME_A));
    expect(material.emissiveMap).toBe(made.get(EMISSIVE));
    expect(material.emissiveIntensity).toBe(0.7);
    expect(material.emissive.getHex()).toBe(0xffffff);
    expect(material.version).toBe(versionBefore + 1);
  });

  it('swaps frames by reference without re-uploading the material', () => {
    const made = mockLoader();
    const material = new THREE.MeshStandardMaterial();
    render(<KioskMapBlink material={material} />);
    const versionAfterInit = material.version;

    tick(7);

    expect(material.map).toBe(made.get(FRAME_B));
    expect(material.version).toBe(versionAfterInit);
    for (const url of [FRAME_A, FRAME_B, EMISSIVE]) {
      const tex = made.get(url);
      expect(tex?.flipY).toBe(false);
      expect(tex?.colorSpace).toBe(THREE.SRGBColorSpace);
    }
  });

  it('restores the original material values and disposes all three textures on unmount', () => {
    const made = mockLoader();
    const material = new THREE.MeshStandardMaterial();
    const originalMap = new THREE.Texture();
    const originalEmissive = new THREE.Texture();
    material.map = originalMap;
    material.emissiveMap = originalEmissive;
    material.emissiveIntensity = 0.25;
    material.emissive.set(0x123456);

    const { unmount } = render(<KioskMapBlink material={material} />);
    const disposes = [FRAME_A, FRAME_B, EMISSIVE].map((url) =>
      vi.spyOn(made.get(url) as THREE.Texture, 'dispose')
    );

    unmount();

    expect(material.map).toBe(originalMap);
    expect(material.emissiveMap).toBe(originalEmissive);
    expect(material.emissiveIntensity).toBe(0.25);
    expect(material.emissive.getHex()).toBe(0x123456);
    for (const spy of disposes) {
      expect(spy).toHaveBeenCalledTimes(1);
    }
  });

  it('changes nothing until all three textures have loaded', () => {
    mockLoader([FRAME_A]);
    const material = new THREE.MeshStandardMaterial();
    const originalMap = material.map;
    const versionBefore = material.version;

    render(<KioskMapBlink material={material} />);
    tick(7);

    expect(material.map).toBe(originalMap);
    expect(material.version).toBe(versionBefore);
  });
});

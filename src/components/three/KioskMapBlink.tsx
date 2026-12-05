'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { KIOSK_MAP_TEXTURE_URLS } from '@/lib/constants/exhibition';
import { disposeTexture } from '@/lib/three/dispose';
import {
  configureKioskTexture,
  createBlinkClock,
  KIOSK_EMISSIVE_INTENSITY,
  type BlinkClock,
} from '@/lib/three/kioskBlink';

interface KioskTextures {
  frameA: THREE.Texture;
  frameB: THREE.Texture;
  emissive: THREE.Texture;
}

export interface KioskMapBlinkProps {
  material: THREE.MeshStandardMaterial;
}

/**
 * Blinks the directory map every 0.7 s by swapping the texture reference, with
 * no upload per swap. Nothing changes until all three textures have loaded.
 */
export function KioskMapBlink({ material }: KioskMapBlinkProps): null {
  const texturesRef = useRef<KioskTextures | null>(null);
  const clockRef = useRef<BlinkClock | null>(null);

  useEffect(() => {
    let cancelled = false;
    let restore: (() => void) | null = null;
    const loaded: Partial<KioskTextures> = {};
    const loader = new THREE.TextureLoader();

    const install = (all: KioskTextures): void => {
      const original = {
        map: material.map,
        emissiveMap: material.emissiveMap,
        emissive: material.emissive.clone(),
        emissiveIntensity: material.emissiveIntensity,
      };
      material.map = all.frameA;
      material.emissiveMap = all.emissive;
      material.emissive.set(0xffffff);
      material.emissiveIntensity = KIOSK_EMISSIVE_INTENSITY;
      material.needsUpdate = true;
      texturesRef.current = all;
      restore = () => {
        material.map = original.map;
        material.emissiveMap = original.emissiveMap;
        material.emissive.copy(original.emissive);
        material.emissiveIntensity = original.emissiveIntensity;
        material.needsUpdate = true;
      };
    };

    const onLoaded = (key: keyof KioskTextures, tex: THREE.Texture): void => {
      if (cancelled) {
        disposeTexture(tex);
        return;
      }
      configureKioskTexture(tex);
      loaded[key] = tex;
      if (loaded.frameA && loaded.frameB && loaded.emissive) {
        install({ frameA: loaded.frameA, frameB: loaded.frameB, emissive: loaded.emissive });
      }
    };

    const warnOnError = (url: string) => () => {
      console.warn(`[kiosk] gagal memuat tekstur peta: ${url}`);
    };

    const entries: Array<[keyof KioskTextures, string]> = [
      ['frameA', KIOSK_MAP_TEXTURE_URLS.frameA],
      ['frameB', KIOSK_MAP_TEXTURE_URLS.frameB],
      ['emissive', KIOSK_MAP_TEXTURE_URLS.emissive],
    ];
    for (const [key, url] of entries) {
      loader.load(
        url,
        (tex) => onLoaded(key, tex),
        undefined,
        warnOnError(url)
      );
    }

    return () => {
      cancelled = true;
      restore?.();
      texturesRef.current = null;
      disposeTexture(loaded.frameA);
      disposeTexture(loaded.frameB);
      disposeTexture(loaded.emissive);
    };
  }, [material]);

  useFrame((_, rawDelta) => {
    const textures = texturesRef.current;
    if (!textures) {
      return;
    }
    if (!clockRef.current) {
      clockRef.current = createBlinkClock();
    }
    if (clockRef.current.advance(rawDelta)) {
      material.map = clockRef.current.frame === 0 ? textures.frameA : textures.frameB;
    }
  });

  return null;
}

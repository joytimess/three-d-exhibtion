import * as THREE from 'three';
import { clampFrameDelta } from '@/lib/three/rpm';

/** Kiosk map frames swap every 0.7 s. */
export const KIOSK_BLINK_INTERVAL_S = 0.7;
/** Emissive strength that makes the kiosk map read as lit. */
export const KIOSK_EMISSIVE_INTENSITY = 0.7;

export interface BlinkClock {
  /** 0 shows frame A, 1 shows frame B. */
  frame: 0 | 1;
  /** Advances by the frame delta. Returns true only when the frame changed. */
  advance(deltaSeconds: number): boolean;
}

/**
 * Accumulator-driven blink clock. A non-finite or negative delta is clamped to
 * zero by clampFrameDelta, so it leaves the accumulator alone.
 */
export function createBlinkClock(intervalS: number = KIOSK_BLINK_INTERVAL_S): BlinkClock {
  if (!(intervalS > 0)) {
    throw new RangeError(`intervalS must be positive: ${intervalS}`);
  }
  let accumulated = 0;
  const clock: BlinkClock = {
    frame: 0,
    advance(deltaSeconds: number): boolean {
      accumulated += clampFrameDelta(deltaSeconds);
      let flips = 0;
      while (accumulated >= intervalS - 1e-9) {
        accumulated -= intervalS;
        flips += 1;
      }
      if (flips % 2 === 0) {
        return false;
      }
      clock.frame = clock.frame === 0 ? 1 : 0;
      return true;
    },
  };
  return clock;
}

/** Kiosk textures: not flipped, sRGB, uploaded once when loaded. */
export function configureKioskTexture(tex: THREE.Texture): void {
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
}

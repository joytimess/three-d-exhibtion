import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  type CameraTween,
  sampleCameraTween,
  smoothstep01,
} from '@/lib/three/cameraTween';

describe('smoothstep01', () => {
  it('eases 0→0, 0.5→0.5, 1→1 and clamps outside [0,1]', () => {
    expect(smoothstep01(0)).toBe(0);
    expect(smoothstep01(0.5)).toBeCloseTo(0.5, 10);
    expect(smoothstep01(1)).toBe(1);
    expect(smoothstep01(-2)).toBe(0);
    expect(smoothstep01(3)).toBe(1);
  });
});

function makeTween(overrides: Partial<CameraTween> = {}): CameraTween {
  return {
    fromPos: new THREE.Vector3(0, 1.6, 0),
    toPos: new THREE.Vector3(1, 1.18, 0),
    fromYaw: 0,
    toYaw: null,
    elapsed: 0,
    duration: 0.35,
    ...overrides,
  };
}

describe('sampleCameraTween', () => {
  it('halfway through the duration the eye height is ~1.39', () => {
    const out = new THREE.Vector3();
    const r = sampleCameraTween(makeTween({ elapsed: 0.175 }), out);
    expect(out.y).toBeCloseTo(1.39, 2);
    expect(r.done).toBe(false);
  });

  it('at the end it snaps to the target and reports done', () => {
    const out = new THREE.Vector3();
    const r = sampleCameraTween(makeTween({ elapsed: 0.35 }), out);
    expect(out.toArray()).toEqual([1, 1.18, 0]);
    expect(r.done).toBe(true);
  });

  it('turns yaw the short way across ±π', () => {
    const out = new THREE.Vector3();
    const mid = sampleCameraTween(
      makeTween({ fromYaw: 3.0, toYaw: -3.0, elapsed: 0.175 }),
      out
    );
    expect(mid.yaw).not.toBeNull();
    expect(Math.abs(mid.yaw as number)).toBeGreaterThan(3.0);

    const end = sampleCameraTween(
      makeTween({ fromYaw: 3.0, toYaw: -3.0, elapsed: 0.35 }),
      out
    );
    expect(end.yaw).toBe(-3.0);
  });
});

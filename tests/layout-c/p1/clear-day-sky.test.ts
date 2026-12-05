import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  CLEAR_DAY_SKY_COLORS,
  CLEAR_DAY_SKY_RADIUS_M,
  buildClearDaySkyGeometry,
  skyColorAtElevation,
} from '@/lib/three/clearDaySky';

const TOL = 1e-3;

function expectColorNear(actual: THREE.Color, expected: string) {
  const e = new THREE.Color(expected);
  expect(Math.abs(actual.r - e.r)).toBeLessThan(TOL);
  expect(Math.abs(actual.g - e.g)).toBeLessThan(TOL);
  expect(Math.abs(actual.b - e.b)).toBeLessThan(TOL);
}

describe('clearDaySky gradient', () => {
  const out = new THREE.Color();

  it('hits zenith at y=1, horizon at y=0, ground at y=-1, upper at y=0.25', () => {
    expectColorNear(skyColorAtElevation(1, out), CLEAR_DAY_SKY_COLORS.zenith);
    expectColorNear(skyColorAtElevation(0, out), CLEAR_DAY_SKY_COLORS.horizon);
    expectColorNear(skyColorAtElevation(-1, out), CLEAR_DAY_SKY_COLORS.ground);
    expectColorNear(skyColorAtElevation(0.25, out), CLEAR_DAY_SKY_COLORS.upper);
  });

  it('gets bluer toward the zenith', () => {
    const high = skyColorAtElevation(0.6, new THREE.Color()).b;
    const low = skyColorAtElevation(0.1, new THREE.Color()).b;
    expect(high).toBeGreaterThan(low);
  });

  it('clamps out-of-range and non-finite elevations', () => {
    expectColorNear(skyColorAtElevation(5, out), CLEAR_DAY_SKY_COLORS.zenith);
    expectColorNear(skyColorAtElevation(-5, out), CLEAR_DAY_SKY_COLORS.ground);
    expectColorNear(skyColorAtElevation(Number.NaN, out), CLEAR_DAY_SKY_COLORS.horizon);
  });
});

describe('buildClearDaySkyGeometry', () => {
  it('carries one vertex color per position', () => {
    const geometry = buildClearDaySkyGeometry();
    const position = geometry.getAttribute('position');
    const color = geometry.getAttribute('color');
    expect(color).toBeDefined();
    expect(color.count).toBe(position.count);
    expect(color.itemSize).toBe(3);
    geometry.dispose();
  });

  it('uses the default radius when none is given', () => {
    const geometry = buildClearDaySkyGeometry();
    geometry.computeBoundingSphere();
    expect(geometry.boundingSphere?.radius).toBeCloseTo(CLEAR_DAY_SKY_RADIUS_M, 3);
    geometry.dispose();
  });
});

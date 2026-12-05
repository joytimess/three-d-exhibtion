import * as THREE from 'three';
import { describe, it, expect, vi } from 'vitest';
import {
  createCurtainResources,
  createPleatedCurtainGeometry,
} from '@/lib/onboarding/curtainGeometry';

describe('M5.2 Pleated curtain geometry and resources', () => {
  it('builds pleated geometry with expected vertex count and depth', () => {
    const opts = {
      width: 4.2,
      height: 6,
      pleats: 9,
      depth: 0.12,
      segmentsX: 96,
      segmentsY: 1,
    };
    const geo = createPleatedCurtainGeometry(opts);
    const pos = geo.attributes.position;
    expect(pos.count).toBe((opts.segmentsX + 1) * (opts.segmentsY + 1));

    let maxAbsZ = 0;
    for (let i = 0; i < pos.count; i += 1) {
      maxAbsZ = Math.max(maxAbsZ, Math.abs(pos.getZ(i)));
    }
    expect(maxAbsZ).toBeCloseTo(opts.depth, 2);
    geo.dispose();
  });

  it('uses exact #18171F curtain and #DAED39 trim colors and disposes all created geometries/materials', () => {
    const geoDisposeSpy = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose');
    const matDisposeSpy = vi.spyOn(THREE.Material.prototype, 'dispose');

    const resources = createCurtainResources();
    expect(resources.curtainMaterial.color.getHexString()).toBe('18171f');
    expect(resources.trimMaterial.color.getHexString()).toBe('daed39');

    resources.dispose();
    expect(geoDisposeSpy.mock.calls.length).toBeGreaterThanOrEqual(4);
    expect(matDisposeSpy.mock.calls.length).toBeGreaterThanOrEqual(5);

    geoDisposeSpy.mockRestore();
    matDisposeSpy.mockRestore();
  });
});

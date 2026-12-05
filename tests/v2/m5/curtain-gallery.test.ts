import * as THREE from 'three';
import { describe, it, expect, vi } from 'vitest';
import {
  animateCurtainFolds,
  captureCurtainBase,
  createCurtainResources,
  createPleatedCurtainGeometry,
  DEFAULT_CURTAIN_OPTIONS,
} from '@/lib/onboarding/curtainGeometry';

function names(root: THREE.Object3D): string[] {
  const out: string[] = [];
  root.traverse((o) => {
    if (o.name) out.push(o.name);
  });
  return out;
}

describe('R2 gallery props from the reference design', () => {
  it('builds 4 arches, 8 poster frames, a hero sculpture on a pedestal and 3 avatar plinths', () => {
    const r = createCurtainResources();
    const n = names(r.corridor);
    expect(n.filter((x) => /^Arch_\d$/.test(x))).toHaveLength(4);
    expect(n.filter((x) => /^PosterFrame_\d+$/.test(x))).toHaveLength(8);
    expect(n).toContain('HeroPedestal');
    expect(n.filter((x) => /^AvatarPlinth_\d$/.test(x))).toHaveLength(3);
    expect(r.hero.name).toBe('HeroSculpture');
    expect(r.hero.parent).toBe(r.corridor);
    r.dispose();
  });

  it('keeps the hero sculpture off the camera axis so the dolly never clips it', () => {
    const r = createCurtainResources();
    expect(Math.abs(r.hero.position.x)).toBeGreaterThan(1.5);
    r.dispose();
  });

  it('uses only theme palette colors in the gallery and curtain props', () => {
    const allowed = new Set(
      ['#FFFAE7', '#FFFFFF', '#EFEDEA', '#DEDBC8', '#18171F', '#2F2F32', '#DAED39', '#EDFA39', '#2498EF', '#FF2875', '#FEAD38', '#8CBA4D']
        .map((h) => new THREE.Color(h).getHexString())
    );
    const r = createCurtainResources();
    const colors = new Set<string>();
    r.corridor.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (mat?.color) colors.add(mat.color.getHexString());
    });
    [r.curtainMaterial, r.trimMaterial, r.rodMaterial].forEach((m) => colors.add(m.color.getHexString()));
    for (const c of colors) expect(allowed.has(c)).toBe(true);
    r.dispose();
  });

  it('disposes every geometry and material it created (grid, rod, trim included)', () => {
    const geos = new Set<unknown>();
    const mats = new Set<unknown>();
    const g = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose').mockImplementation(function (this: unknown) {
      geos.add(this);
    });
    const m = vi.spyOn(THREE.Material.prototype, 'dispose').mockImplementation(function (this: unknown) {
      mats.add(this);
    });
    const r = createCurtainResources();
    const expectedGeos = new Set<unknown>([r.geometry, r.rightGeometry, r.trimGeometry, r.rodGeometry]);
    const expectedMats = new Set<unknown>([r.curtainMaterial, r.trimMaterial, r.rodMaterial]);
    r.corridor.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) expectedGeos.add(mesh.geometry);
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => expectedMats.add(x));
      else if (mat) expectedMats.add(mat);
    });
    r.dispose();
    for (const x of expectedGeos) expect(geos.has(x)).toBe(true);
    for (const x of expectedMats) expect(mats.has(x)).toBe(true);
    g.mockRestore();
    m.mockRestore();
  });

  it('gives each panel its own geometry (folds are out of phase) sharing one flat base', () => {
    const r = createCurtainResources();
    expect(r.rightGeometry).not.toBe(r.geometry);
    expect(r.base.x).toHaveLength(r.geometry.attributes.position.count);
    r.dispose();
  });

  it('exposes the ref-sized curtain panel (8 x 12.5 with 40 x 18 segments)', () => {
    expect(DEFAULT_CURTAIN_OPTIONS.width).toBe(8);
    expect(DEFAULT_CURTAIN_OPTIONS.height).toBe(12.5);
    expect(DEFAULT_CURTAIN_OPTIONS.segmentsX).toBe(40);
    expect(DEFAULT_CURTAIN_OPTIONS.segmentsY).toBe(18);
  });
});

describe('R2 animateCurtainFolds', () => {
  it('moves vertices in Z over time, bounded, without touching X/Y', () => {
    const geo = createPleatedCurtainGeometry();
    const base = captureCurtainBase(geo);
    const pos = geo.attributes.position;
    const x0 = pos.getX(7);
    const y0 = pos.getY(7);

    animateCurtainFolds(geo, base, 'left', 0, 0);
    const z0 = pos.getZ(7);
    animateCurtainFolds(geo, base, 'left', 1.3, 0);
    const z1 = pos.getZ(7);
    expect(z1).not.toBeCloseTo(z0, 4);

    let maxAbs = 0;
    for (let i = 0; i < pos.count; i += 1) maxAbs = Math.max(maxAbs, Math.abs(pos.getZ(i)));
    expect(maxAbs).toBeLessThanOrEqual(0.34 + 0.07 + 1e-6);
    expect(pos.getX(7)).toBe(x0);
    expect(pos.getY(7)).toBe(y0);
    geo.dispose();
  });

  it('folds deeper and denser as the curtain opens', () => {
    const geo = createPleatedCurtainGeometry();
    const base = captureCurtainBase(geo);
    const pos = geo.attributes.position;
    const maxAt = (open: number) => {
      let m = 0;
      for (let t = 0; t < 6; t += 0.25) {
        animateCurtainFolds(geo, base, 'right', t, open);
        for (let i = 0; i < pos.count; i += 1) m = Math.max(m, Math.abs(pos.getZ(i)));
      }
      return m;
    };
    expect(maxAt(1)).toBeGreaterThan(maxAt(0));
    geo.dispose();
  });

  it('left and right panels are out of phase', () => {
    const geo = createPleatedCurtainGeometry();
    const base = captureCurtainBase(geo);
    const pos = geo.attributes.position;
    animateCurtainFolds(geo, base, 'left', 2, 0.5);
    const left = pos.getZ(11);
    animateCurtainFolds(geo, base, 'right', 2, 0.5);
    expect(pos.getZ(11)).not.toBeCloseTo(left, 4);
    geo.dispose();
  });
});

import * as THREE from 'three';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import {
  animateCurtainFolds,
  AVATAR_SLOTS,
  captureCurtainBase,
  createCurtainResources,
  createPleatedCurtainGeometry,
  DEFAULT_CURTAIN_OPTIONS,
  generateWoodPlanks,
  STATUE_POSITION,
} from '@/lib/onboarding/curtainGeometry';
import { CAMERA_END_Z } from '@/lib/onboarding/stages';

function names(root: THREE.Object3D): string[] {
  const out: string[] = [];
  root.traverse((o) => {
    if (o.name) out.push(o.name);
  });
  return out;
}

function findMesh(root: THREE.Object3D, name: string): THREE.Mesh {
  const found = root.getObjectByName(name);
  if (!found) throw new Error(`missing ${name}`);
  return found as THREE.Mesh;
}

const fakeCtx = { fillRect: vi.fn(), fillStyle: '' } as unknown as CanvasRenderingContext2D;

describe('R5 corridor: white walls, brown wood floor, centered statue, natural props', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fakeCtx as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('textures the floor with repeating planks when a 2D canvas is available', () => {
    const r = createCurtainResources();
    const mat = findMesh(r.corridor, 'Floor_Wood').material as THREE.MeshStandardMaterial;
    expect(mat.map).toBeInstanceOf(THREE.CanvasTexture);
    expect(mat.map?.wrapS).toBe(THREE.RepeatWrapping);
    expect(mat.map?.repeat.x).toBeGreaterThan(4);
    expect(mat.map?.colorSpace).toBe(THREE.SRGBColorSpace);
    r.dispose();
  });

  it('falls back to a brown tint without a canvas context', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const r = createCurtainResources();
    const mat = findMesh(r.corridor, 'Floor_Wood').material as THREE.MeshStandardMaterial;
    expect(mat.map).toBeNull();
    expect(mat.color.r).toBeGreaterThan(mat.color.b);
    r.dispose();
  });

  it('has a white wall on the left and the right of the corridor', () => {
    const r = createCurtainResources();
    for (const side of ['Wall_Left', 'Wall_Right']) {
      const wall = findMesh(r.corridor, side);
      const mat = wall.material as THREE.MeshStandardMaterial;
      expect(mat.color.getHexString()).toBe('ffffff');
    }
    expect(findMesh(r.corridor, 'Wall_Left').position.x).toBeLessThan(0);
    expect(findMesh(r.corridor, 'Wall_Right').position.x).toBeGreaterThan(0);
    r.dispose();
  });

  it('lays a wood floor at ground level', () => {
    const r = createCurtainResources();
    const floor = findMesh(r.corridor, 'Floor_Wood');
    expect(floor.position.y).toBe(0);
    expect(floor.rotation.x).toBeCloseTo(-Math.PI / 2);
    r.dispose();
  });

  it('generates deterministic brown wood planks with staggered joints', () => {
    const a = generateWoodPlanks(16, 7);
    const b = generateWoodPlanks(16, 7);
    expect(a).toEqual(b);
    expect(a).toHaveLength(16);
    for (const plank of a) {
      expect(plank.color).toMatch(/^#[0-9a-f]{6}$/);
      const r = parseInt(plank.color.slice(1, 3), 16);
      const g = parseInt(plank.color.slice(3, 5), 16);
      const bl = parseInt(plank.color.slice(5, 7), 16);
      expect(r).toBeGreaterThan(g);
      expect(g).toBeGreaterThan(bl);
      expect(plank.jointOffset).toBeGreaterThanOrEqual(0);
      expect(plank.jointOffset).toBeLessThan(1);
    }
    expect(new Set(a.map((p) => p.color)).size).toBeGreaterThan(4);
    expect(a).not.toEqual(generateWoodPlanks(16, 8));
  });

  it('puts the statue pedestal on the corridor center line, beyond the avatar row', () => {
    const r = createCurtainResources();
    const pedestal = findMesh(r.corridor, 'HeroPedestal');
    expect(pedestal.position.x).toBe(0);
    expect(STATUE_POSITION.x).toBe(0);
    for (const slot of AVATAR_SLOTS) {
      expect(slot.z).toBeGreaterThan(STATUE_POSITION.z);
    }
    r.dispose();
  });

  it('lays three avatar slots in a row on the floor, camera ends before them', () => {
    expect(AVATAR_SLOTS).toHaveLength(3);
    expect(AVATAR_SLOTS.map((s) => s.x)).toEqual([-2.6, 0, 2.6]);
    for (const slot of AVATAR_SLOTS) expect(slot.z).toBeLessThan(CAMERA_END_Z - 3);
    const r = createCurtainResources();
    const n = names(r.corridor);
    expect(n.filter((x) => /^AvatarPlatform_\d$/.test(x))).toHaveLength(3);
    r.dispose();
  });

  it('keeps posters on both walls and drops the dark arches and hero icosahedron', () => {
    const r = createCurtainResources();
    const n = names(r.corridor);
    expect(n.filter((x) => /^PosterFrame_\d+$/.test(x))).toHaveLength(8);
    expect(n.some((x) => /^Arch_/.test(x))).toBe(false);
    expect(n).not.toContain('HeroSculpture');
    r.dispose();
  });

  it('hangs the curtain from the rod down to the floor', () => {
    expect(DEFAULT_CURTAIN_OPTIONS.height).toBe(7);
    expect(DEFAULT_CURTAIN_OPTIONS.width).toBe(8);
    expect(DEFAULT_CURTAIN_OPTIONS.segmentsX).toBe(40);
    expect(DEFAULT_CURTAIN_OPTIONS.segmentsY).toBe(18);
  });

  it('disposes every geometry, material and texture it created', () => {
    const geos = new Set<unknown>();
    const mats = new Set<unknown>();
    const texs = new Set<unknown>();
    const g = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose').mockImplementation(function (this: unknown) {
      geos.add(this);
    });
    const m = vi.spyOn(THREE.Material.prototype, 'dispose').mockImplementation(function (this: unknown) {
      mats.add(this);
    });
    const t = vi.spyOn(THREE.Texture.prototype, 'dispose').mockImplementation(function (this: unknown) {
      texs.add(this);
    });
    const r = createCurtainResources();
    const expectedGeos = new Set<unknown>([r.geometry, r.rightGeometry, r.trimGeometry, r.rodGeometry]);
    const expectedMats = new Set<unknown>([r.curtainMaterial, r.trimMaterial, r.rodMaterial]);
    const expectedTexs = new Set<unknown>();
    r.corridor.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) expectedGeos.add(mesh.geometry);
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      const list = Array.isArray(mat) ? mat : mat ? [mat] : [];
      for (const x of list) {
        expectedMats.add(x);
        const map = (x as THREE.MeshStandardMaterial).map;
        if (map) expectedTexs.add(map);
      }
    });
    r.dispose();
    for (const x of expectedGeos) expect(geos.has(x)).toBe(true);
    for (const x of expectedMats) expect(mats.has(x)).toBe(true);
    for (const x of expectedTexs) expect(texs.has(x)).toBe(true);
    g.mockRestore();
    m.mockRestore();
    t.mockRestore();
  });

  it('gives each panel its own geometry sharing one flat base', () => {
    const r = createCurtainResources();
    expect(r.rightGeometry).not.toBe(r.geometry);
    expect(r.base.x).toHaveLength(r.geometry.attributes.position.count);
    r.dispose();
  });
});

describe('R5 animateCurtainFolds (black waving drape)', () => {
  it('waves in Z over time, bounded, without touching X/Y', () => {
    const geo = createPleatedCurtainGeometry();
    const base = captureCurtainBase(geo);
    const pos = geo.attributes.position;
    // a vertex near the hem (largest hang) so the wave amplitude is non-trivial
    let hem = 0;
    for (let i = 0; i < pos.count; i += 1) if (base.y[i] < base.y[hem]) hem = i;
    const x0 = pos.getX(hem);
    const y0 = pos.getY(hem);

    animateCurtainFolds(geo, base, 'left', 0, 0);
    const z0 = pos.getZ(hem);
    animateCurtainFolds(geo, base, 'left', 1.3, 0);
    const z1 = pos.getZ(hem);
    expect(z1).not.toBeCloseTo(z0, 3);

    let maxAbs = 0;
    for (let i = 0; i < pos.count; i += 1) maxAbs = Math.max(maxAbs, Math.abs(pos.getZ(i)));
    expect(maxAbs).toBeLessThanOrEqual(0.4 + 0.08 + 1e-6);
    expect(pos.getX(hem)).toBe(x0);
    expect(pos.getY(hem)).toBe(y0);
    geo.dispose();
  });

  it('the hem swings more than the top, which is pinned to the rod', () => {
    const geo = createPleatedCurtainGeometry();
    const base = captureCurtainBase(geo);
    const pos = geo.attributes.position;
    let top = 0;
    let hem = 0;
    for (let i = 0; i < pos.count; i += 1) {
      if (base.y[i] > base.y[top]) top = i;
      if (base.y[i] < base.y[hem]) hem = i;
    }
    let topMax = 0;
    let hemMax = 0;
    for (let t = 0; t < 8; t += 0.1) {
      animateCurtainFolds(geo, base, 'right', t, 0.5);
      topMax = Math.max(topMax, Math.abs(pos.getZ(top)));
      hemMax = Math.max(hemMax, Math.abs(pos.getZ(hem)));
    }
    expect(hemMax).toBeGreaterThan(topMax);
    geo.dispose();
  });

  it('folds deeper as the curtain opens', () => {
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

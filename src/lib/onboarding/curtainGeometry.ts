import * as THREE from 'three';
import { THEME_HEX } from '@/lib/constants/theme';

export interface PleatedCurtainOptions {
  width: number;
  height: number;
  pleats: number;
  depth: number;
  segmentsX: number;
  segmentsY: number;
}

/** One curtain panel; two panels meet at the seam (reference design: 8 x 12.5). */
export const DEFAULT_CURTAIN_OPTIONS: PleatedCurtainOptions = {
  width: 8,
  height: 12.5,
  pleats: 4,
  depth: 0.34,
  segmentsX: 40,
  segmentsY: 18,
};

export const CURTAIN_COLOR = THEME_HEX.ink;
export const CURTAIN_TRIM_COLOR = THEME_HEX.accent;
export const CURTAIN_TRIM_WIDTH = 0.11;
export const CURTAIN_TRIM_DEPTH = 0.45;
/** Height of the camera-facing corridor floor (reference design). */
export const FLOOR_Y = -2.2;
export const ROD_POSITION: readonly [number, number, number] = [0, 7.6, 0.15];

export function createPleatedCurtainGeometry(
  opts: PleatedCurtainOptions = DEFAULT_CURTAIN_OPTIONS
): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(
    opts.width,
    opts.height,
    opts.segmentsX,
    opts.segmentsY
  );
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const u = (position.getX(i) + opts.width / 2) / opts.width;
    position.setZ(i, Math.sin(u * opts.pleats * Math.PI * 2) * opts.depth);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

export interface CurtainBase {
  x: Float32Array;
  y: Float32Array;
}

/** Snapshot of the flat X/Y layout so folds can be re-derived every frame. */
export function captureCurtainBase(geometry: THREE.BufferGeometry): CurtainBase {
  const position = geometry.attributes.position;
  const x = new Float32Array(position.count);
  const y = new Float32Array(position.count);
  for (let i = 0; i < position.count; i += 1) {
    x[i] = position.getX(i);
    y[i] = position.getY(i);
  }
  return { x, y };
}

/** Breathing pleats: deeper and denser as the curtain gathers open. */
export function animateCurtainFolds(
  geometry: THREE.BufferGeometry,
  base: CurtainBase,
  side: 'left' | 'right',
  time: number,
  openAmount: number
): void {
  const position = geometry.attributes.position;
  const frequency = 2.6 + openAmount * 1.4;
  const amplitude = 0.34 + openAmount * 0.22;
  const phase = side === 'left' ? 0 : 1.5;
  for (let i = 0; i < position.count; i += 1) {
    const breeze = Math.sin(base.x[i] * frequency + time * 1.35 + phase) * amplitude;
    const drape = Math.cos(base.y[i] * 0.45 - time * 0.9) * 0.07;
    position.setZ(i, breeze + drape);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
}

export interface CurtainResources {
  /** Left panel (folds animate per panel, so each has its own geometry). */
  geometry: THREE.BufferGeometry;
  rightGeometry: THREE.BufferGeometry;
  /** Flat X/Y layout shared by both panels. */
  base: CurtainBase;
  trimGeometry: THREE.BufferGeometry;
  rodGeometry: THREE.BufferGeometry;
  curtainMaterial: THREE.MeshStandardMaterial;
  trimMaterial: THREE.MeshStandardMaterial;
  rodMaterial: THREE.MeshStandardMaterial;
  /** Gallery behind the curtain: floor, arches, posters, hero, plinths. */
  corridor: THREE.Group;
  /** Rotating sculpture, child of `corridor`. */
  hero: THREE.Mesh;
  dispose(): void;
}

const ARCH_Z = [-2.5, -8, -13.5, -19] as const;
const POSTER_Z_START = -3.5;
const POSTER_Z_STEP = 4.2;
const POSTER_X = 4.7;
const POSTER_COLORS = [
  THEME_HEX.info,
  THEME_HEX.warning,
  THEME_HEX.success,
  THEME_HEX.danger,
] as const;
const PLINTH_Z = -19.5;
const PLINTH_COLORS = [THEME_HEX.warning, THEME_HEX.success, THEME_HEX.inkSoft] as const;
const HERO_POSITION = new THREE.Vector3(2.4, 1.0, -6);

/** Editorial light gallery corridor behind the 3D curtain (reference design). */
export function createCurtainResources(): CurtainResources {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const geo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const mat = (color: string, roughness: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness, ...extra });
    materials.push(m);
    return m;
  };

  const geometry = geo(createPleatedCurtainGeometry());
  const rightGeometry = geo(createPleatedCurtainGeometry());
  const base = captureCurtainBase(geometry);
  const trimGeometry = geo(
    new THREE.BoxGeometry(CURTAIN_TRIM_WIDTH, DEFAULT_CURTAIN_OPTIONS.height, CURTAIN_TRIM_DEPTH)
  );
  const rodGeometry = geo(new THREE.BoxGeometry(18, 0.55, 0.6));
  const curtainMaterial = mat(CURTAIN_COLOR, 0.78, { metalness: 0.08, side: THREE.DoubleSide });
  const trimMaterial = mat(CURTAIN_TRIM_COLOR, 0.4);
  const rodMaterial = mat(THEME_HEX.ink, 0.5);

  const inkMat = mat(THEME_HEX.ink, 0.65);
  const whiteMat = mat(THEME_HEX.surface, 0.85);
  const limeMat = mat(THEME_HEX.accent, 0.45);
  const floorMat = mat(THEME_HEX.muted, 0.9);

  const corridor = new THREE.Group();
  corridor.name = 'OnboardingCorridor';

  const floor = new THREE.Mesh(geo(new THREE.PlaneGeometry(40, 80)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, FLOOR_Y, -20);
  corridor.add(floor);

  const grid = new THREE.GridHelper(60, 48, THEME_HEX.line, THEME_HEX.line);
  grid.position.set(0, FLOOR_Y + 0.02, -20);
  geometries.push(grid.geometry);
  const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material];
  materials.push(...gridMaterials);
  corridor.add(grid);

  const pillarGeo = geo(new THREE.BoxGeometry(0.65, 8.2, 0.8));
  const beamGeo = geo(new THREE.BoxGeometry(11.45, 0.7, 0.8));
  const stripGeo = geo(new THREE.BoxGeometry(10.1, 0.14, 0.86));
  ARCH_Z.forEach((z, i) => {
    const group = new THREE.Group();
    group.name = `Arch_${i}`;
    const pillarMat = i % 2 === 0 ? inkMat : whiteMat;
    const left = new THREE.Mesh(pillarGeo, pillarMat);
    left.position.set(-5.4, 1.9, 0);
    const right = new THREE.Mesh(pillarGeo, pillarMat);
    right.position.set(5.4, 1.9, 0);
    const beam = new THREE.Mesh(beamGeo, inkMat);
    beam.position.set(0, 6, 0);
    const strip = new THREE.Mesh(stripGeo, limeMat);
    strip.position.set(0, 5.58, 0);
    group.add(left, right, beam, strip);
    group.position.z = z;
    corridor.add(group);
  });

  const frameOuterGeo = geo(new THREE.BoxGeometry(0.14, 3, 2.3));
  const frameInnerGeo = geo(new THREE.BoxGeometry(0.16, 2.55, 1.9));
  const frameArtGeo = geo(new THREE.BoxGeometry(0.18, 1.35, 1.35));
  const artMats = POSTER_COLORS.map((c) => mat(c, 0.6));
  let posterIndex = 0;
  for (let i = 0; i < 4; i += 1) {
    [-POSTER_X, POSTER_X].forEach((x, side) => {
      const frame = new THREE.Group();
      frame.name = `PosterFrame_${posterIndex}`;
      posterIndex += 1;
      frame.add(
        new THREE.Mesh(frameOuterGeo, inkMat),
        new THREE.Mesh(frameInnerGeo, whiteMat),
        new THREE.Mesh(frameArtGeo, artMats[(i + side) % artMats.length])
      );
      frame.position.set(x, 1.6, POSTER_Z_START - i * POSTER_Z_STEP);
      corridor.add(frame);
    });
  }

  const pedestal = new THREE.Mesh(geo(new THREE.BoxGeometry(1.7, 2.1, 1.7)), whiteMat);
  pedestal.name = 'HeroPedestal';
  pedestal.position.set(HERO_POSITION.x, -1.15, HERO_POSITION.z);
  corridor.add(pedestal);

  const hero = new THREE.Mesh(
    geo(new THREE.IcosahedronGeometry(0.85, 0)),
    mat(THEME_HEX.ink, 0.4, { metalness: 0.15, flatShading: true })
  );
  hero.name = 'HeroSculpture';
  hero.position.copy(HERO_POSITION);
  corridor.add(hero);

  const plinthGeo = geo(new THREE.CylinderGeometry(0.7, 0.8, 1.1, 8));
  const figureGeo = geo(new THREE.ConeGeometry(0.48, 1.6, 6));
  PLINTH_COLORS.forEach((color, i) => {
    const x = (i - 1) * 2.6;
    const plinth = new THREE.Group();
    plinth.name = `AvatarPlinth_${i}`;
    const base = new THREE.Mesh(plinthGeo, whiteMat);
    base.position.set(0, -1.65, 0);
    const figure = new THREE.Mesh(figureGeo, mat(color, 0.6, { flatShading: true }));
    figure.position.set(0, -0.3, 0);
    plinth.add(base, figure);
    plinth.position.set(x, 0, PLINTH_Z);
    corridor.add(plinth);
  });

  return {
    geometry,
    rightGeometry,
    base,
    trimGeometry,
    rodGeometry,
    curtainMaterial,
    trimMaterial,
    rodMaterial,
    corridor,
    hero,
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

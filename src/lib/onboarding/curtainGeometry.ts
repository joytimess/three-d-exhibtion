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

/** One black drape panel (two meet at the seam), hanging from the rod to the floor. */
export const DEFAULT_CURTAIN_OPTIONS: PleatedCurtainOptions = {
  width: 8,
  height: 7,
  pleats: 4,
  depth: 0.34,
  segmentsX: 40,
  segmentsY: 18,
};

export const CURTAIN_COLOR = THEME_HEX.ink;
export const CURTAIN_TRIM_COLOR = THEME_HEX.accent;
export const CURTAIN_TRIM_WIDTH = 0.06;
export const CURTAIN_TRIM_DEPTH = 0.45;
/** Panel center height: the hem just clears the floor. */
export const CURTAIN_CENTER_Y = DEFAULT_CURTAIN_OPTIONS.height / 2 + 0.03;
export const ROD_POSITION: readonly [number, number, number] = [0, 7.2, 0.15];

export const WALL_HEIGHT = 6;
export const CORRIDOR_HALF_WIDTH = 5;
export const CORRIDOR_END_Z = -26;
export const STATUE_POSITION = { x: 0, y: 1.2, z: -17 } as const;
export const AVATAR_SLOTS = [
  { x: -2.6, z: -10 },
  { x: 0, z: -10 },
  { x: 2.6, z: -10 },
] as const;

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
  /** 0 at the rod (pinned) to 1 at the free hem. */
  hang: Float32Array;
}

/** Snapshot of the flat layout so folds can be re-derived every frame. */
export function captureCurtainBase(geometry: THREE.BufferGeometry): CurtainBase {
  const position = geometry.attributes.position;
  const x = new Float32Array(position.count);
  const y = new Float32Array(position.count);
  const hang = new Float32Array(position.count);
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < position.count; i += 1) {
    x[i] = position.getX(i);
    y[i] = position.getY(i);
    minY = Math.min(minY, y[i]);
    maxY = Math.max(maxY, y[i]);
  }
  const span = maxY - minY || 1;
  for (let i = 0; i < position.count; i += 1) {
    hang[i] = (maxY - y[i]) / span;
  }
  return { x, y, hang };
}

/**
 * Wind-blown black drape: ripples travel up the cloth, the hem swings freely
 * while the top stays pinned to the rod, and the pleats deepen as it gathers.
 */
export function animateCurtainFolds(
  geometry: THREE.BufferGeometry,
  base: CurtainBase,
  side: 'left' | 'right',
  time: number,
  openAmount: number
): void {
  const position = geometry.attributes.position;
  const frequency = 2.6 + openAmount * 1.4;
  const amplitude = 0.22 + openAmount * 0.1;
  const phase = side === 'left' ? 0 : 1.5;
  for (let i = 0; i < position.count; i += 1) {
    const free = 0.35 + 0.65 * base.hang[i];
    const main = Math.sin(base.x[i] * frequency + base.y[i] * 0.5 + time * 1.35 + phase);
    const ripple = Math.sin(base.x[i] * frequency * 2.3 - time * 0.8 + phase) * 0.25;
    const drape = Math.cos(base.y[i] * 0.45 - time * 0.9) * 0.08 * base.hang[i];
    position.setZ(i, (main + ripple) * amplitude * free + drape);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
}

export interface WoodPlank {
  color: string;
  /** 0..1 position of this plank's end joint along its length. */
  jointOffset: number;
  /** 0..1 grain darkness. */
  grain: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hex2(n: number): string {
  return Math.round(n).toString(16).padStart(2, '0');
}

/** Deterministic brown plank palette (red > green > blue in every plank). */
export function generateWoodPlanks(count: number, seed: number): WoodPlank[] {
  const rand = mulberry32(seed);
  const planks: WoodPlank[] = [];
  for (let i = 0; i < count; i += 1) {
    const r = 112 + rand() * 52;
    const g = r * (0.5 + rand() * 0.08);
    const b = r * (0.25 + rand() * 0.06);
    planks.push({
      color: `#${hex2(r)}${hex2(g)}${hex2(b)}`,
      jointOffset: rand() * 0.999,
      grain: rand(),
    });
  }
  return planks;
}

const WOOD_TEXTURE_SIZE = 512;
const WOOD_PLANK_COUNT = 16;
/** One texture tile covers 2 m x 2 m: 16 planks of 12.5 cm. */
export const WOOD_TILE_METERS = 2;

/** Plank floor texture; null where no 2D canvas exists (SSR, unit tests). */
export function createWoodFloorTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = WOOD_TEXTURE_SIZE;
  canvas.height = WOOD_TEXTURE_SIZE;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  if (!ctx) return null;

  const planks = generateWoodPlanks(WOOD_PLANK_COUNT, 20260);
  const w = WOOD_TEXTURE_SIZE / WOOD_PLANK_COUNT;
  const rand = mulberry32(99);
  planks.forEach((plank, i) => {
    const x = i * w;
    ctx.fillStyle = plank.color;
    ctx.fillRect(x, 0, w, WOOD_TEXTURE_SIZE);
    // grain: thin darker streaks along the plank
    for (let g = 0; g < 7; g += 1) {
      ctx.fillStyle = `rgba(40, 22, 10, ${0.05 + plank.grain * 0.1})`;
      ctx.fillRect(x + rand() * (w - 2), 0, 0.6 + rand() * 1.2, WOOD_TEXTURE_SIZE);
    }
    // staggered end joint
    const jy = plank.jointOffset * WOOD_TEXTURE_SIZE;
    ctx.fillStyle = 'rgba(30, 16, 8, 0.55)';
    ctx.fillRect(x, jy, w, 1.5);
    // seam between planks
    ctx.fillStyle = 'rgba(30, 16, 8, 0.45)';
    ctx.fillRect(x, 0, 1, WOOD_TEXTURE_SIZE);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export interface CurtainResources {
  /** Left panel (folds animate per panel, so each has its own geometry). */
  geometry: THREE.BufferGeometry;
  rightGeometry: THREE.BufferGeometry;
  /** Flat layout shared by both panels. */
  base: CurtainBase;
  trimGeometry: THREE.BufferGeometry;
  rodGeometry: THREE.BufferGeometry;
  curtainMaterial: THREE.MeshPhysicalMaterial;
  trimMaterial: THREE.MeshStandardMaterial;
  rodMaterial: THREE.MeshStandardMaterial;
  /** Gallery behind the curtain: wood floor, white walls, posters, pedestal, platforms. */
  corridor: THREE.Group;
  dispose(): void;
}

const POSTER_COLORS = [
  THEME_HEX.info,
  THEME_HEX.warning,
  THEME_HEX.success,
  THEME_HEX.danger,
] as const;
const WALL_START_Z = -0.6;
const FLOOR_FRONT_Z = 14;
const WOOD_TINT = '#8a5a35';
const SLAT_SPACING = 1.8;
const SLAT_COUNT = Math.floor((WALL_START_Z - CORRIDOR_END_Z) / SLAT_SPACING);

/** Daylit gallery corridor behind the black drape: white walls, wood floor. */
export function createCurtainResources(): CurtainResources {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const geo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const mat = (
    color: string,
    roughness: number,
    extra: Partial<THREE.MeshStandardMaterialParameters> = {}
  ) => {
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
  const rodGeometry = geo(new THREE.BoxGeometry(18, 0.3, 0.3));

  const curtainMaterial = new THREE.MeshPhysicalMaterial({
    color: CURTAIN_COLOR,
    roughness: 0.82,
    side: THREE.DoubleSide,
    sheen: 1,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(THEME_HEX.inkSoft),
  });
  materials.push(curtainMaterial);
  const trimMaterial = mat(CURTAIN_TRIM_COLOR, 0.4);
  const rodMaterial = mat(THEME_HEX.ink, 0.5, { metalness: 0.3 });

  const wallMat = mat(THEME_HEX.surface, 0.95);
  const inkMat = mat(THEME_HEX.ink, 0.65);
  const whiteMat = mat(THEME_HEX.surface, 0.85);
  const woodTexture = createWoodFloorTexture();
  if (woodTexture) textures.push(woodTexture);
  const floorMat = mat(woodTexture ? '#ffffff' : WOOD_TINT, 0.62, woodTexture ? { map: woodTexture } : {});
  const baseboardMat = mat('#4a2c17', 0.6);

  const corridor = new THREE.Group();
  corridor.name = 'OnboardingCorridor';

  const floorLength = FLOOR_FRONT_Z - CORRIDOR_END_Z;
  const floorWidth = 24;
  if (woodTexture) {
    woodTexture.repeat.set(floorWidth / WOOD_TILE_METERS, floorLength / WOOD_TILE_METERS);
  }
  const floor = new THREE.Mesh(geo(new THREE.PlaneGeometry(floorWidth, floorLength)), floorMat);
  floor.name = 'Floor_Wood';
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, (FLOOR_FRONT_Z + CORRIDOR_END_Z) / 2);
  floor.receiveShadow = true;
  corridor.add(floor);

  const wallLength = WALL_START_Z - CORRIDOR_END_Z;
  const wallCenterZ = (WALL_START_Z + CORRIDOR_END_Z) / 2;
  const wallGeo = geo(new THREE.BoxGeometry(0.3, WALL_HEIGHT, wallLength));
  const baseboardGeo = geo(new THREE.BoxGeometry(0.06, 0.14, wallLength));
  for (const side of [-1, 1] as const) {
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.name = side < 0 ? 'Wall_Left' : 'Wall_Right';
    wall.position.set(side * (CORRIDOR_HALF_WIDTH + 0.15), WALL_HEIGHT / 2, wallCenterZ);
    wall.castShadow = true;
    wall.receiveShadow = true;
    corridor.add(wall);
    const board = new THREE.Mesh(baseboardGeo, baseboardMat);
    board.position.set(side * (CORRIDOR_HALF_WIDTH - 0.03), 0.07, wallCenterZ);
    corridor.add(board);
  }
  const endWall = new THREE.Mesh(
    geo(new THREE.BoxGeometry(CORRIDOR_HALF_WIDTH * 2 + 0.6, WALL_HEIGHT, 0.3)),
    wallMat
  );
  endWall.name = 'Wall_End';
  endWall.position.set(0, WALL_HEIGHT / 2, CORRIDOR_END_Z - 0.15);
  endWall.receiveShadow = true;
  corridor.add(endWall);

  // Open timber-style ceiling slats: white beams that let the sun stripe the floor.
  const slatGeo = geo(new THREE.BoxGeometry(CORRIDOR_HALF_WIDTH * 2 + 0.6, 0.22, 0.28));
  for (let i = 0; i < SLAT_COUNT; i += 1) {
    const slat = new THREE.Mesh(slatGeo, whiteMat);
    slat.name = `CeilingSlat_${i}`;
    slat.position.set(0, WALL_HEIGHT - 0.11, WALL_START_Z - 0.8 - i * SLAT_SPACING);
    slat.castShadow = true;
    corridor.add(slat);
  }

  const frameOuterGeo = geo(new THREE.BoxGeometry(0.08, 2.2, 1.7));
  const frameInnerGeo = geo(new THREE.BoxGeometry(0.1, 1.85, 1.4));
  const frameArtGeo = geo(new THREE.BoxGeometry(0.12, 1.0, 1.0));
  const artMats = POSTER_COLORS.map((c) => mat(c, 0.6));
  let posterIndex = 0;
  for (let i = 0; i < 4; i += 1) {
    ([-1, 1] as const).forEach((side, sideIdx) => {
      const frame = new THREE.Group();
      frame.name = `PosterFrame_${posterIndex}`;
      posterIndex += 1;
      frame.add(
        new THREE.Mesh(frameOuterGeo, inkMat),
        new THREE.Mesh(frameInnerGeo, whiteMat),
        new THREE.Mesh(frameArtGeo, artMats[(i + sideIdx) % artMats.length])
      );
      frame.position.set(side * (CORRIDOR_HALF_WIDTH - 0.1), 2.0, -3.5 - i * 5);
      corridor.add(frame);
    });
  }

  const pedestalBaseGeo = geo(new THREE.CylinderGeometry(0.95, 1.05, 0.15, 32));
  const pedestalGeo = geo(new THREE.CylinderGeometry(0.72, 0.8, STATUE_POSITION.y - 0.15, 32));
  const pedestalBase = new THREE.Mesh(pedestalBaseGeo, whiteMat);
  pedestalBase.name = 'HeroPedestalBase';
  pedestalBase.position.set(STATUE_POSITION.x, 0.075, STATUE_POSITION.z);
  const pedestal = new THREE.Mesh(pedestalGeo, whiteMat);
  pedestal.name = 'HeroPedestal';
  pedestal.position.set(
    STATUE_POSITION.x,
    0.15 + (STATUE_POSITION.y - 0.15) / 2,
    STATUE_POSITION.z
  );
  for (const m of [pedestalBase, pedestal]) {
    m.castShadow = true;
    m.receiveShadow = true;
    corridor.add(m);
  }

  const platformGeo = geo(new THREE.CylinderGeometry(0.8, 0.85, 0.1, 32));
  AVATAR_SLOTS.forEach((slot, i) => {
    const platform = new THREE.Mesh(platformGeo, whiteMat);
    platform.name = `AvatarPlatform_${i}`;
    platform.position.set(slot.x, 0.05, slot.z);
    platform.receiveShadow = true;
    corridor.add(platform);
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
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

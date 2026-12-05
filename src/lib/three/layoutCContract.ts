import { BLENDER_NODE_NAMES } from '@/lib/constants/exhibition';

/**
 * Kontrak nama node `museum_layout_c.glb` (PRD §2.2). Konstanta murni: tidak
 * mengimpor three.js sehingga dapat diuji langsung terhadap file GLB asli.
 */

export const SEAT_NODE_IDS = [
  'Seat_Lounge_01',
  'Seat_Lounge_02',
  'Seat_Lounge_03',
  'Seat_Lounge_04',
  'Seat_Courtyard_01',
  'Seat_Courtyard_02',
  'Seat_Courtyard_03',
  'Seat_Courtyard_04',
  'Seat_Courtyard_05',
  'Seat_Courtyard_06',
] as const;

/** Virtual seats derived at runtime from `OBJ_KaryaSelatan_Bench` in the GLB. */
export const BENCH_SEAT_IDS = ['Seat_Bench_01', 'Seat_Bench_02'] as const;

export type GlbSeatNodeId = (typeof SEAT_NODE_IDS)[number];
export type BenchSeatNodeId = (typeof BENCH_SEAT_IDS)[number];
export type SeatNodeId = GlbSeatNodeId | BenchSeatNodeId;

export const ALL_SEAT_NODE_IDS: readonly SeatNodeId[] = [
  ...SEAT_NODE_IDS,
  ...BENCH_SEAT_IDS,
];

const SEAT_ID_SET: ReadonlySet<string> = new Set<string>(ALL_SEAT_NODE_IDS);

export function isSeatNodeId(value: unknown): value is SeatNodeId {
  return typeof value === 'string' && SEAT_ID_SET.has(value);
}

export const SEAT_FURNITURE_NODE_NAMES = {
  lounge: 'OBJ_Lounge_Sofa_L',
  courtyard: 'OBJ_Courtyard_Bench_Ring',
  bench: 'OBJ_KaryaSelatan_Bench',
} as const;

const SLOT_COUNT = 32;

/** `slotIndex` 0-based. Lempar `RangeError` di luar 0..31. */
export function slotNodeName(kind: 'Model' | 'Poster', slotIndex: number): string {
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= SLOT_COUNT) {
    throw new RangeError(`slotIndex di luar 0..31: ${slotIndex}`);
  }
  return `Slot_${kind}_${String(slotIndex + 1).padStart(2, '0')}`;
}

export const HERO_NODE_NAMES = {
  slot: 'Hero_Slot_Joseph_Plateau',
  statue: 'Hero_Joseph_Plateau',
  collider: 'Hero_Joseph_Plateau_Collider',
} as const;

export const DIRECTORY_TOTEM_NODE_NAME = 'OBJ_Lobby_Directory_Totem' as const;
export const DIRECTORY_MAP_MATERIAL_NAME = 'MAT_Directory_Map' as const;

/**
 * 80 node kontrak (catatan: PRD dan plan menulis "81"; rincian 32+32+10+1+1+3+1
 * menghasilkan 80, dan GLB asli memuatnya tepat sekali masing-masing).
 */
export const LAYOUT_C_REQUIRED_NODE_NAMES: readonly string[] = [
  ...Array.from({ length: SLOT_COUNT }, (_, i) => slotNodeName('Model', i)),
  ...Array.from({ length: SLOT_COUNT }, (_, i) => slotNodeName('Poster', i)),
  ...SEAT_NODE_IDS,
  BLENDER_NODE_NAMES.navFloor,
  BLENDER_NODE_NAMES.colliderWall,
  HERO_NODE_NAMES.slot,
  HERO_NODE_NAMES.statue,
  HERO_NODE_NAMES.collider,
  DIRECTORY_TOTEM_NODE_NAME,
];

export const POSTER_FRAME_SIZE_M = { width: 1.1, height: 1.55 } as const;

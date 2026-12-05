import { MAX_EXHIBITION_SLOTS } from '@/lib/constants/exhibition';
import type { Booth } from '@/types/database';

/**
 * Where each of the 32 exhibition slots sits on the museum floor plan
 * (`MuseumFloorPlan`, kiosk-map coordinates). Derived from the world positions
 * of the `Slot_Model_NN` nodes in `museum_layout_c.glb`
 * (mapX = 827 - 31 * worldX — the plan is mirrored east-west, mapY = 485 + (19.85 - worldZ) * 31), then nudged
 * inside the room each slot belongs to so wall-mounted slots stay readable.
 */
export interface SlotMapPosition {
  zone: string;
  x: number;
  y: number;
}

export const SLOT_MAP_POSITIONS: readonly SlotMapPosition[] = [
  { zone: 'Galeri', x: 1426, y: 1237 }, // 01
  { zone: 'Galeri', x: 1426, y: 1086 }, // 02
  { zone: 'Galeri', x: 1426, y: 935 }, // 03
  { zone: 'Galeri', x: 1181, y: 1296 }, // 04
  { zone: 'Galeri', x: 1181, y: 1026 }, // 05
  { zone: 'Galeri', x: 1181, y: 930 }, // 06
  { zone: 'Galeri', x: 1181, y: 842 }, // 07
  { zone: 'Ruang A', x: 1422, y: 660 }, // 08
  { zone: 'Ruang A', x: 1422, y: 529 }, // 09
  { zone: 'Ruang A', x: 1327, y: 519 }, // 10
  { zone: 'Hall Utama', x: 1004, y: 519 }, // 11
  { zone: 'Hall Utama', x: 892, y: 519 }, // 12
  { zone: 'Hall Utama', x: 762, y: 519 }, // 13
  { zone: 'Hall Utama', x: 648, y: 519 }, // 14
  { zone: 'Hall Utama', x: 1004, y: 700 }, // 15
  { zone: 'Hall Utama', x: 648, y: 700 }, // 16
  { zone: 'Hall Utama', x: 932, y: 753 }, // 17
  { zone: 'Hall Utama', x: 720, y: 753 }, // 18
  { zone: 'Ruang B', x: 327, y: 519 }, // 19
  { zone: 'Ruang B', x: 232, y: 529 }, // 20
  { zone: 'Ruang B', x: 232, y: 660 }, // 21
  { zone: 'Oktagon', x: 494, y: 1030 }, // 22
  { zone: 'Oktagon', x: 269, y: 960 }, // 23
  { zone: 'Oktagon', x: 229, y: 1040 }, // 24
  { zone: 'Oktagon', x: 274, y: 1125 }, // 25
  { zone: 'Oktagon', x: 439, y: 1140 }, // 26
  { zone: 'Bulat 2', x: 406, y: 1476 }, // 27
  { zone: 'Bulat 2', x: 260, y: 1476 }, // 28
  { zone: 'Bulat 2', x: 409, y: 1640 }, // 29
  { zone: 'Bulat 2', x: 333, y: 1668 }, // 30
  { zone: 'Bulat 2', x: 333, y: 1446 }, // 31
  { zone: 'Bulat 2', x: 257, y: 1640 }, // 32
];

export interface SlotOccupant {
  id: string;
  title: string;
  status: Booth['status'];
}

export interface SlotOption {
  index: number;
  /** "Slot 01" */
  label: string;
  zone: string;
  x: number;
  y: number;
  occupant: SlotOccupant | null;
  /** True when the occupant is the work currently being edited. */
  isCurrent: boolean;
  /** Selectable = empty, or already held by the work being edited. */
  selectable: boolean;
}

export type SlotFilterMode = 'all' | 'free' | 'taken';

export function slotLabel(index: number): string {
  return `Slot ${String(index + 1).padStart(2, '0')}`;
}

export function buildSlotOptions(
  booths: readonly Pick<Booth, 'id' | 'title' | 'status' | 'slot_index'>[],
  currentBoothId?: string
): SlotOption[] {
  const occupants = new Map<number, SlotOccupant>();
  for (const booth of booths) {
    if (Number.isInteger(booth.slot_index) && !occupants.has(booth.slot_index)) {
      occupants.set(booth.slot_index, {
        id: booth.id,
        title: booth.title,
        status: booth.status,
      });
    }
  }

  return Array.from({ length: MAX_EXHIBITION_SLOTS }, (_, index) => {
    const pos = SLOT_MAP_POSITIONS[index];
    const occupant = occupants.get(index) ?? null;
    const isCurrent = occupant !== null && occupant.id === currentBoothId;
    return {
      index,
      label: slotLabel(index),
      zone: pos.zone,
      x: pos.x,
      y: pos.y,
      occupant,
      isCurrent,
      selectable: occupant === null || isCurrent,
    };
  });
}

export function filterSlotOptions(
  options: readonly SlotOption[],
  query: string,
  mode: SlotFilterMode
): SlotOption[] {
  const q = query.trim().toLowerCase();
  return options.filter((option) => {
    const free = option.occupant === null;
    if (mode === 'free' && !free) return false;
    if (mode === 'taken' && free) return false;
    if (q.length === 0) return true;
    const haystack = [
      option.label,
      String(option.index + 1),
      option.zone,
      free ? 'kosong' : 'terisi',
      option.occupant?.title ?? '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

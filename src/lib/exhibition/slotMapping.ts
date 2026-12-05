import { MAX_EXHIBITION_SLOTS } from '@/lib/constants/exhibition';
import type { BoothWithCategory } from '@/types/database';

export interface SlotMappingResult {
  /** Length = slotCount. Index = 0-based slot index. */
  slots: Array<BoothWithCategory | null>;
  /** Published booths that did not fit in any slot, oldest first. */
  overflowIds: string[];
}

function compareByCreatedThenId(a: BoothWithCategory, b: BoothWithCategory): number {
  if (a.created_at < b.created_at) return -1;
  if (a.created_at > b.created_at) return 1;
  if (a.id < b.id) return -1;
  if (a.id > b.id) return 1;
  return 0;
}

function isClaimableIndex(index: number | null, slotCount: number): index is number {
  return index !== null && Number.isInteger(index) && index >= 0 && index < slotCount;
}

/**
 * Deterministically assigns published booths to exhibition slots.
 *
 * Booths are ordered by created_at, then id. Pass 1 gives each booth its own
 * valid slot_index if that slot is still free. Pass 2 moves the rest (conflicts,
 * out-of-range or missing indexes) into the smallest empty slot. Booths that
 * find no free slot are returned in overflowIds rather than thrown.
 */
export function mapBoothsToSlots(
  booths: readonly BoothWithCategory[],
  slotCount: number = MAX_EXHIBITION_SLOTS
): SlotMappingResult {
  const slots: Array<BoothWithCategory | null> = Array.from(
    { length: slotCount },
    () => null
  );
  const published = booths
    .filter((booth) => booth.status === 'published')
    .slice()
    .sort(compareByCreatedThenId);

  const leftovers: BoothWithCategory[] = [];
  for (const booth of published) {
    const index = booth.slot_index;
    if (isClaimableIndex(index, slotCount) && slots[index] === null) {
      slots[index] = booth;
    } else {
      leftovers.push(booth);
    }
  }

  const overflowIds: string[] = [];
  let cursor = 0;
  for (const booth of leftovers) {
    while (cursor < slotCount && slots[cursor] !== null) {
      cursor += 1;
    }
    if (cursor >= slotCount) {
      overflowIds.push(booth.id);
      continue;
    }
    slots[cursor] = booth;
  }

  return { slots, overflowIds };
}

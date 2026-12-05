import { MAX_EXHIBITION_SLOTS } from '@/lib/constants/exhibition';
import type { Booth, BoothStatus, BoothWithCategory } from '@/types/database';

export interface DashboardCounters {
  total: number;
  published: number;
  draft: number;
  slotsUsed: number;
  slotCapacity: typeof MAX_EXHIBITION_SLOTS;
}

export type StatusFilter = 'all' | BoothStatus;

export interface DashboardFilter {
  status: StatusFilter;
  categoryId: 'all' | string;
  query: string;
}

export function formatSlotLabel(slotIndex: number): string {
  const num = Math.max(0, Math.floor(slotIndex)) + 1;
  return `Slot ${String(num).padStart(2, '0')}`;
}

export function computeDashboardCounters(
  booths: readonly Booth[]
): DashboardCounters {
  let published = 0;
  let draft = 0;
  const distinctSlots = new Set<number>();

  for (const booth of booths) {
    if (booth.status === 'published') {
      published += 1;
    } else {
      draft += 1;
    }
    if (Number.isInteger(booth.slot_index) && booth.slot_index >= 0) {
      distinctSlots.add(booth.slot_index);
    }
  }

  return {
    total: booths.length,
    published,
    draft,
    slotsUsed: distinctSlots.size,
    slotCapacity: MAX_EXHIBITION_SLOTS,
  };
}

export function filterDashboardBooths(
  booths: readonly BoothWithCategory[],
  filter: DashboardFilter
): BoothWithCategory[] {
  const normalizedQuery = filter.query.trim().toLowerCase();

  return booths.filter((booth) => {
    if (filter.status !== 'all' && booth.status !== filter.status) {
      return false;
    }

    if (filter.categoryId !== 'all' && booth.category_id !== filter.categoryId) {
      return false;
    }

    if (normalizedQuery.length === 0) {
      return true;
    }

    const slotLabel = formatSlotLabel(booth.slot_index).toLowerCase();
    const haystack = `${booth.title} ${booth.description} ${booth.category?.name ?? ''} ${slotLabel}`.toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}

export function getFreeSlots(
  booths: readonly Booth[],
  exceptBoothId?: string
): number[] {
  const used = new Set<number>();
  for (const booth of booths) {
    if (exceptBoothId && booth.id === exceptBoothId) {
      continue;
    }
    used.add(booth.slot_index);
  }

  const free: number[] = [];
  for (let i = 0; i < MAX_EXHIBITION_SLOTS; i += 1) {
    if (!used.has(i)) {
      free.push(i);
    }
  }
  return free;
}

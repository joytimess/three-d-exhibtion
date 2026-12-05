import { describe, expect, it } from 'vitest';
import { mapBoothsToSlots } from '@/lib/exhibition/slotMapping';
import type { BoothWithCategory } from '@/types/database';

function makeBooth(
  id: string,
  overrides: Partial<BoothWithCategory> = {}
): BoothWithCategory {
  return {
    id,
    owner_id: 'admin-1',
    title: `Karya ${id}`,
    description: '',
    model_url: `https://example.test/${id}.glb`,
    poster_url: `https://example.test/${id}.webp`,
    interaction_type: 'static',
    spin_axis: null,
    default_rpm: 0,
    max_rpm: 0,
    status: 'published',
    rejection_reason: null,
    slot_index: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    category_id: 'cat-1',
    category: null,
    ...overrides,
  } as BoothWithCategory;
}

function at(second: number): string {
  return new Date(Date.UTC(2026, 0, 1, 0, 0, second)).toISOString();
}

// The DB column is nullable, but the generated app type says number. Null is a real runtime input.
const NULL_SLOT = null as unknown as number;

describe('mapBoothsToSlots', () => {
  it('drops non-published booths', () => {
    const result = mapBoothsToSlots([
      makeBooth('draft-1', { status: 'draft', slot_index: 5 }),
    ]);
    expect(result.slots.filter((s) => s !== null)).toHaveLength(0);
    expect(result.overflowIds).toEqual([]);
  });

  it('honours a valid slot_index', () => {
    const result = mapBoothsToSlots([makeBooth('a', { slot_index: 5 })]);
    expect(result.slots[5]?.id).toBe('a');
  });

  it('resolves two booths claiming the same slot by created_at', () => {
    const result = mapBoothsToSlots([
      makeBooth('newer', { slot_index: 2, created_at: at(10) }),
      makeBooth('older', { slot_index: 2, created_at: at(1) }),
    ]);
    expect(result.slots[2]?.id).toBe('older');
    expect(result.slots[0]?.id).toBe('newer');
    expect(result.overflowIds).toEqual([]);
  });

  it('relocates an out-of-range slot_index to the smallest empty slot', () => {
    const result = mapBoothsToSlots([makeBooth('a', { slot_index: 40 })]);
    expect(result.slots[0]?.id).toBe('a');
    expect(result.overflowIds).toEqual([]);
  });

  it('relocates a null or non-integer slot_index', () => {
    const result = mapBoothsToSlots([
      makeBooth('null-slot', { slot_index: NULL_SLOT, created_at: at(1) }),
      makeBooth('fraction', { slot_index: 1.5, created_at: at(2) }),
    ]);
    expect(result.slots[0]?.id).toBe('null-slot');
    expect(result.slots[1]?.id).toBe('fraction');
  });

  it('breaks identical created_at ties by id so the mapping is stable', () => {
    const result = mapBoothsToSlots([
      makeBooth('zeta', { slot_index: NULL_SLOT, created_at: at(1) }),
      makeBooth('alpha', { slot_index: NULL_SLOT, created_at: at(1) }),
    ]);
    expect(result.slots[0]?.id).toBe('alpha');
    expect(result.slots[1]?.id).toBe('zeta');
  });

  it('reports the newest booth as overflow when 33 valid booths compete for 32 slots', () => {
    const booths = Array.from({ length: 33 }, (_, i) =>
      makeBooth(`b-${i}`, { slot_index: i, created_at: at(i) })
    );
    const result = mapBoothsToSlots(booths);
    expect(result.slots).toHaveLength(32);
    expect(result.slots.every((s) => s !== null)).toBe(true);
    expect(result.overflowIds).toEqual(['b-32']);
  });

  it('returns 32 nulls and no overflow for empty input', () => {
    const result = mapBoothsToSlots([]);
    expect(result.slots).toHaveLength(32);
    expect(result.slots.every((s) => s === null)).toBe(true);
    expect(result.overflowIds).toEqual([]);
  });
});

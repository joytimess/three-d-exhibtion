import { describe, it, expect } from 'vitest';
import {
  computeDashboardCounters,
  filterDashboardBooths,
  formatSlotLabel,
  getFreeSlots,
} from '@/lib/dashboard/workspace';
import type { BoothWithCategory } from '@/types/database';

function makeBooth(overrides: Partial<BoothWithCategory>): BoothWithCategory {
  return {
    id: 'b1',
    owner_id: 'admin-1',
    title: 'Zoetrope Klasik',
    description: 'Silinder animasi optik abad 19 yang berputar.',
    category_id: 'cat-2',
    category: { id: 'cat-2', slug: 'zoetrope', name: 'Zoetrope' },
    model_url: 'https://example.com/models/a/1.glb',
    poster_url: 'https://example.com/posters/a/1.webp',
    interaction_type: 'axis_spin',
    spin_axis: 'y',
    default_rpm: 30,
    max_rpm: 120,
    status: 'published',
    slot_index: 0,
    created_at: '2026-12-05T00:00:00Z',
    updated_at: '2026-12-05T00:00:00Z',
    ...overrides,
  };
}

describe('dashboard workspace pure logic', () => {
  const b1 = makeBooth({ id: 'b1', status: 'draft', slot_index: 0, title: 'Thaumatrope Burung', category_id: 'cat-1', category: { id: 'cat-1', slug: 'thaumatrope', name: 'Thaumatrope' } });
  const b2 = makeBooth({ id: 'b2', status: 'published', slot_index: 2, title: 'Zoetrope Kuda', category_id: 'cat-2', category: { id: 'cat-2', slug: 'zoetrope', name: 'Zoetrope' } });
  const b3 = makeBooth({ id: 'b3', status: 'published', slot_index: 6, title: 'Praxinoscope Cermin', category_id: 'cat-4', category: { id: 'cat-4', slug: 'praxinoscope', name: 'Praxinoscope' } });

  it('computes counters for mixed booths and empty list', () => {
    expect(computeDashboardCounters([b1, b2, b3])).toEqual({
      total: 3,
      published: 2,
      draft: 1,
      slotsUsed: 3,
      slotCapacity: 32,
    });

    expect(computeDashboardCounters([])).toEqual({
      total: 0,
      published: 0,
      draft: 0,
      slotsUsed: 0,
      slotCapacity: 32,
    });
  });

  it('filters by status, categoryId, slot label, and trimmed query', () => {
    const all = [b1, b2, b3];
    expect(filterDashboardBooths(all, { status: 'draft', categoryId: 'all', query: '' }).map((b) => b.id)).toEqual(['b1']);
    expect(filterDashboardBooths(all, { status: 'all', categoryId: 'cat-4', query: '' }).map((b) => b.id)).toEqual(['b3']);
    expect(filterDashboardBooths(all, { status: 'all', categoryId: 'all', query: 'slot 07' }).map((b) => b.id)).toEqual(['b3']);
    expect(filterDashboardBooths(all, { status: 'all', categoryId: 'all', query: '  ZOE ' }).map((b) => b.id)).toEqual(['b2']);
  });

  it('formats 1-based zero-padded slot labels', () => {
    expect(formatSlotLabel(0)).toBe('Slot 01');
    expect(formatSlotLabel(6)).toBe('Slot 07');
    expect(formatSlotLabel(31)).toBe('Slot 32');
  });

  it('returns free slots ascending and honors exceptBoothId', () => {
    const free = getFreeSlots([b1, b2]);
    expect(free).toHaveLength(30);
    expect(free.slice(0, 4)).toEqual([1, 3, 4, 5]);

    const freeForEdit = getFreeSlots([b1, b2], 'b1');
    expect(freeForEdit).toHaveLength(31);
    expect(freeForEdit[0]).toBe(0);
  });
});

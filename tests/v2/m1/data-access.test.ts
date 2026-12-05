import { describe, it, expect } from 'vitest';
import {
  BOOTH_SELECT_WITH_CATEGORY,
  fetchAllBoothsForAdmin,
  fetchPublishedBooths,
} from '@/lib/supabase/booths';
import { fetchCategories } from '@/lib/supabase/categories';
import { fakeError, recordQuery } from '../helpers/fakeSupabase';

describe('v2 Supabase data access', () => {
  it('fetchPublishedBooths filters published, joins category, and orders by slot_index', async () => {
    const calls = recordQuery({ data: [], error: null });
    const rows = await fetchPublishedBooths(calls.client);
    expect(rows).toEqual([]);
    expect(calls.table).toBe('booths');
    expect(calls.select).toBe(BOOTH_SELECT_WITH_CATEGORY);
    expect(calls.select).toBe('*, category:categories(id, slug, name)');
    expect(calls.eq).toEqual(['status', 'published']);
    expect(calls.order).toEqual(['slot_index', { ascending: true }]);
  });

  it('fetchAllBoothsForAdmin orders by updated_at desc and coalesces null description', async () => {
    const calls = recordQuery({
      data: [
        {
          id: 'b1',
          owner_id: null,
          title: 'Zoetrope',
          description: null,
          category_id: 'c2',
          model_url: 'https://x/m.glb',
          poster_url: 'https://x/p.webp',
          interaction_type: 'axis_spin',
          spin_axis: 'y',
          default_rpm: 30,
          max_rpm: 120,
          status: 'draft',
          slot_index: 0,
          created_at: '2026-12-05T00:00:00Z',
          updated_at: '2026-12-05T00:00:00Z',
          category: { id: 'c2', slug: 'zoetrope', name: 'Zoetrope' },
        },
      ],
      error: null,
    });
    const rows = await fetchAllBoothsForAdmin(calls.client);
    expect(calls.select).toBe(BOOTH_SELECT_WITH_CATEGORY);
    expect(calls.order).toEqual(['updated_at', { ascending: false }]);
    expect(rows[0].description).toBe('');
    expect(rows[0].category?.name).toBe('Zoetrope');
  });

  it('fetchCategories orders by sort_order', async () => {
    const calls = recordQuery({ data: [], error: null });
    await fetchCategories(calls.client);
    expect(calls.table).toBe('categories');
    expect(calls.order).toEqual(['sort_order', { ascending: true }]);
  });

  it('throws Indonesian error on failure', async () => {
    await expect(fetchCategories(fakeError('boom'))).rejects.toThrow('Gagal memuat kategori');
    await expect(fetchPublishedBooths(fakeError('boom'))).rejects.toThrow('Gagal memuat');
  });
});

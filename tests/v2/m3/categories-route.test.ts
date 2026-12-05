import { describe, it, expect, vi } from 'vitest';

const { mockFetchCategories } = vi.hoisted(() => ({
  mockFetchCategories: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: vi.fn().mockResolvedValue({}),
}));

vi.mock('@/lib/supabase/categories', () => ({
  fetchCategories: (...args: unknown[]) => mockFetchCategories(...args),
}));

import { GET } from '@/app/api/categories/route';

describe('GET /api/categories', () => {
  it('returns 6 categories with public cache header', async () => {
    mockFetchCategories.mockResolvedValue([
      { id: '1', slug: 'thaumatrope', name: 'Thaumatrope', sort_order: 1, created_at: '2026-01-01T00:00:00Z' },
      { id: '2', slug: 'zoetrope', name: 'Zoetrope', sort_order: 2, created_at: '2026-01-01T00:00:00Z' },
      { id: '3', slug: 'flipbook-kineograph', name: 'Flipbook / Kineograph', sort_order: 3, created_at: '2026-01-01T00:00:00Z' },
      { id: '4', slug: 'praxinoscope', name: 'Praxinoscope', sort_order: 4, created_at: '2026-01-01T00:00:00Z' },
      { id: '5', slug: 'zoopraxiscope', name: 'Zoopraxiscope', sort_order: 5, created_at: '2026-01-01T00:00:00Z' },
      { id: '6', slug: 'phenakistoscope', name: 'Phenakistoscope', sort_order: 6, created_at: '2026-01-01T00:00:00Z' },
    ]);

    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toContain('max-age=300');
    const json = await res.json();
    expect(json.categories).toHaveLength(6);
  });

  it('returns 500 Indonesian error on failure', async () => {
    mockFetchCategories.mockRejectedValue(new Error('db down'));
    const res = await GET();
    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json).toEqual({ error: 'Gagal memuat kategori.' });
  });
});

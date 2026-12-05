import { describe, expect, it, vi } from 'vitest';

const { mockFetchPublishedBooths } = vi.hoisted(() => ({
  mockFetchPublishedBooths: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: vi.fn().mockResolvedValue({}),
}));

vi.mock('@/lib/supabase/booths', () => ({
  fetchPublishedBooths: (...args: unknown[]) => mockFetchPublishedBooths(...args),
}));

import { GET } from '@/app/api/booths/route';

describe('GET /api/booths', () => {
  it('returns the published booths with no-store caching', async () => {
    mockFetchPublishedBooths.mockResolvedValue([{ id: 'a', status: 'published' }]);

    const res = await GET();

    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({ booths: [{ id: 'a', status: 'published' }] });
  });

  it('returns a 500 Indonesian error without leaking the database message', async () => {
    mockFetchPublishedBooths.mockRejectedValue(new Error('relation "booths" does not exist'));

    const res = await GET();

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Gagal memuat karya' });
  });
});

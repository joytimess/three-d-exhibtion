import { describe, it, expect, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  deleteBooth,
  patchBoothStatus,
} from '@/lib/api/boothsHandler';
import { storagePathFromPublicUrl } from '@/lib/supabase/storagePaths';
import type { Database } from '@/types/database';

function makeHandlerClient(opts: {
  role: 'anonymous' | 'forbidden' | 'admin';
  existingRow?: Record<string, unknown> | null;
  storageRemoveError?: { message: string } | null;
}) {
  const storageRemove = vi.fn().mockResolvedValue({
    data: [],
    error: opts.storageRemoveError ?? null,
  });

  const existing = opts.existingRow ?? {
    id: 'b1',
    owner_id: 'admin-1',
    title: 'Zoetrope',
    description: 'Silinder animasi optik.',
    category_id: 'cat-2',
    model_url: 'https://proj.supabase.co/storage/v1/object/public/exhibition-assets/models/x/a.glb',
    poster_url: 'https://proj.supabase.co/storage/v1/object/public/exhibition-assets/posters/x/a.webp',
    interaction_type: 'axis_spin',
    spin_axis: 'y',
    default_rpm: 30,
    max_rpm: 120,
    status: 'draft',
    slot_index: 0,
    created_at: '2026-12-05T00:00:00Z',
    updated_at: '2026-12-05T00:00:00Z',
    category: { id: 'cat-2', slug: 'zoetrope', name: 'Zoetrope' },
  };

  let currentRow = opts.existingRow === null ? null : { ...existing };

  const client = {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: {
          user:
            opts.role === 'anonymous'
              ? null
              : { id: opts.role === 'admin' ? 'admin-1' : 'user-2' },
        },
        error: null,
      }),
    },
    storage: {
      from: vi.fn().mockReturnValue({
        remove: storageRemove,
      }),
    },
    from(table: string) {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data:
                  opts.role === 'admin'
                    ? { role: 'admin', display_name: 'Admin' }
                    : null,
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'booths') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: currentRow, error: null }),
            }),
          }),
          update: (patch: Record<string, unknown>) => ({
            eq: () => ({
              select: () => ({
                maybeSingle: async () => {
                  if (!currentRow) return { data: null, error: null };
                  currentRow = { ...currentRow, ...patch };
                  return { data: currentRow, error: null };
                },
              }),
            }),
          }),
          delete: () => ({
            eq: async () => ({ error: null }),
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  } as unknown as SupabaseClient<Database>;

  return { client, storageRemove };
}

describe('M2.5 booths/[id] handler & storagePathFromPublicUrl', () => {
  it('returns 401 for anonymous and 403 for non-admin', async () => {
    const anon = makeHandlerClient({ role: 'anonymous' });
    expect((await patchBoothStatus(anon.client, 'b1', { status: 'published' })).status).toBe(401);

    const nonAdmin = makeHandlerClient({ role: 'forbidden' });
    expect((await patchBoothStatus(nonAdmin.client, 'b1', { status: 'published' })).status).toBe(403);
  });

  it('returns 422 for invalid status', async () => {
    const admin = makeHandlerClient({ role: 'admin' });
    expect(await patchBoothStatus(admin.client, 'b1', { status: 'approved' })).toEqual({
      status: 422,
      body: { errors: { status: 'Status tidak valid.' } },
    });
  });

  it('returns 404 when booth does not exist', async () => {
    const admin = makeHandlerClient({ role: 'admin', existingRow: null });
    expect((await patchBoothStatus(admin.client, 'missing', { status: 'published' })).status).toBe(404);
  });

  it('updates status to published and returns 200 { booth }', async () => {
    const admin = makeHandlerClient({ role: 'admin' });
    const res = await patchBoothStatus(admin.client, 'b1', { status: 'published' });
    expect(res.status).toBe(200);
    expect((res.body as { booth: { status: string } }).booth.status).toBe('published');
  });

  it('deletes row then both storage objects', async () => {
    const admin = makeHandlerClient({ role: 'admin' });
    const res = await deleteBooth(admin.client, 'b1');
    expect(res.status).toBe(200);
    expect(admin.storageRemove).toHaveBeenCalledWith([
      'models/x/a.glb',
      'posters/x/a.webp',
    ]);
  });

  it('returns storageCleanup partial if storage removal fails', async () => {
    const admin = makeHandlerClient({
      role: 'admin',
      storageRemoveError: { message: 'storage down' },
    });
    const res = await deleteBooth(admin.client, 'b1');
    expect(res).toEqual({
      status: 200,
      body: { deleted: true, storageCleanup: 'partial' },
    });
  });

  it('storagePathFromPublicUrl extracts bucket path and ignores foreign urls', () => {
    expect(
      storagePathFromPublicUrl(
        'https://proj.supabase.co/storage/v1/object/public/exhibition-assets/models/u1/abc.glb'
      )
    ).toBe('models/u1/abc.glb');
    expect(storagePathFromPublicUrl('https://evil.com/a.glb')).toBeNull();
    expect(
      storagePathFromPublicUrl(
        'https://proj.supabase.co/storage/v1/object/public/exhibition-assets/other/secret.glb'
      )
    ).toBeNull();
  });
});

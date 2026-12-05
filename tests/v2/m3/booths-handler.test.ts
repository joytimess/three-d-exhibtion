import { describe, it, expect, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createBooth, updateBooth } from '@/lib/api/boothsHandler';
import type { Database } from '@/types/database';

const VALID_BODY = {
  title: 'Zoetrope Victorian',
  description: 'Silinder animasi optik abad ke-19 dengan dua belas bingkai gambar.',
  category_id: 'cat-2',
  slot_index: 2,
  interaction_type: 'axis_spin',
  spin_axis: 'y',
  default_rpm: 30,
  max_rpm: 120,
  status: 'draft',
  model_path: 'models/admin-1/asset-01.glb',
  poster_path: 'posters/admin-1/asset-01.webp',
};

function makeApiClient(opts: {
  role: 'anonymous' | 'forbidden' | 'admin';
  modelSize?: number | null;
  posterSize?: number | null;
  insertError?: { code?: string; message: string } | null;
  updateError?: { code?: string; message: string } | null;
  existingRow?: Record<string, unknown> | null;
}) {
  const storageRemove = vi.fn().mockResolvedValue({ data: [], error: null });
  const storageList = vi.fn(async (folder: string, { search }: { search?: string } = {}) => {
    if (folder.startsWith('models/')) {
      if (opts.modelSize === null) return { data: [], error: null };
      return {
        data: [{ name: search ?? 'asset-01.glb', metadata: { size: opts.modelSize ?? 1024 } }],
        error: null,
      };
    }
    if (folder.startsWith('posters/')) {
      if (opts.posterSize === null) return { data: [], error: null };
      return {
        data: [{ name: search ?? 'asset-01.webp', metadata: { size: opts.posterSize ?? 512 } }],
        error: null,
      };
    }
    return { data: [], error: null };
  });

  const existing = opts.existingRow ?? {
    id: 'b1',
    owner_id: 'admin-1',
    title: 'Old Title',
    description: 'Deskripsi lama yang cukup panjang untuk validasi.',
    category_id: 'cat-2',
    model_url: 'https://proj.supabase.co/storage/v1/object/public/exhibition-assets/models/admin-1/old.glb',
    poster_url: 'https://proj.supabase.co/storage/v1/object/public/exhibition-assets/posters/admin-1/old.webp',
    interaction_type: 'static',
    spin_axis: null,
    default_rpm: 0,
    max_rpm: 120,
    status: 'draft',
    slot_index: 2,
    created_at: '2026-12-05T00:00:00Z',
    updated_at: '2026-12-05T00:00:00Z',
    category: { id: 'cat-2', slug: 'zoetrope', name: 'Zoetrope' },
  };

  let lastInserted: Record<string, unknown> | null = null;
  const mutable = {
    insertError: opts.insertError ?? null,
    updateError: opts.updateError ?? null,
  };

  const client = {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: opts.role === 'anonymous' ? null : { id: 'admin-1' } },
        error: null,
      }),
    },
    storage: {
      from: vi.fn().mockReturnValue({
        remove: storageRemove,
        list: storageList,
        getPublicUrl: (p: string) => ({
          data: { publicUrl: `https://proj.supabase.co/storage/v1/object/public/exhibition-assets/${p}` },
        }),
      }),
    },
    from(table: string) {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: opts.role === 'admin' ? { role: 'admin', display_name: 'Admin' } : null,
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'categories') {
        return {
          select: () => ({
            order: async () => ({
              data: [
                { id: 'cat-1', slug: 'thaumatrope', name: 'Thaumatrope', sort_order: 1, created_at: '2026-01-01T00:00:00Z' },
                { id: 'cat-2', slug: 'zoetrope', name: 'Zoetrope', sort_order: 2, created_at: '2026-01-01T00:00:00Z' },
              ],
              error: null,
            }),
          }),
        };
      }
      if (table === 'booths') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: opts.existingRow === null ? null : existing,
                error: null,
              }),
            }),
          }),
          insert: (row: Record<string, unknown>) => {
            lastInserted = row;
            return {
              select: () => ({
                single: async () => {
                  if (mutable.insertError) {
                    return { data: null, error: mutable.insertError };
                  }
                  return {
                    data: {
                      id: 'new-1',
                      created_at: '2026-12-05T00:00:00Z',
                      updated_at: '2026-12-05T00:00:00Z',
                      ...row,
                      category: { id: 'cat-2', slug: 'zoetrope', name: 'Zoetrope' },
                    },
                    error: null,
                  };
                },
              }),
            };
          },
          update: (patch: Record<string, unknown>) => ({
            eq: () => ({
              select: () => ({
                maybeSingle: async () => {
                  if (mutable.updateError) {
                    return { data: null, error: mutable.updateError };
                  }
                  return { data: { ...existing, ...patch }, error: null };
                },
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  } as unknown as SupabaseClient<Database>;

  return {
    client,
    storageRemove,
    getLastInserted: () => lastInserted,
    setInsertError: (e: { code?: string; message: string } | null) => {
      mutable.insertError = e;
    },
  };
}

describe('M3.2 boothsHandler createBooth & updateBooth', () => {
  it('returns 400 on malformed JSON', async () => {
    const admin = makeApiClient({ role: 'admin' });
    expect((await createBooth(admin.client, '{oops')).status).toBe(400);
  });

  it('401 rolls back uploaded files', async () => {
    const anon = makeApiClient({ role: 'anonymous' });
    const r = await createBooth(anon.client, JSON.stringify(VALID_BODY));
    expect(r.status).toBe(401);
    expect(anon.storageRemove).toHaveBeenCalledWith([
      VALID_BODY.model_path,
      VALID_BODY.poster_path,
    ]);
  });

  it('422 lists field errors and rolls back', async () => {
    const admin = makeApiClient({ role: 'admin' });
    const r = await createBooth(admin.client, JSON.stringify({ ...VALID_BODY, title: '' }));
    expect(r).toMatchObject({
      status: 422,
      body: { errors: { title: 'Judul wajib diisi (3–120 karakter).' } },
    });
    expect(admin.storageRemove).toHaveBeenCalledTimes(1);
  });

  it('422 when stored model exceeds 8 MB and rolls back', async () => {
    const admin = makeApiClient({ role: 'admin', modelSize: 9 * 1024 * 1024 });
    const r = await createBooth(admin.client, JSON.stringify(VALID_BODY));
    expect(r.status).toBe(422);
    expect((r.body as { errors: Record<string, string> }).errors.model_path).toMatch(/8 MB/i);
    expect(admin.storageRemove).toHaveBeenCalledWith([
      VALID_BODY.model_path,
      VALID_BODY.poster_path,
    ]);
  });

  it('maps 23505 to 409 and rolls back (Review Focus #3)', async () => {
    const admin = makeApiClient({ role: 'admin' });
    admin.setInsertError({ code: '23505', message: 'duplicate key' });
    const r = await createBooth(admin.client, JSON.stringify(VALID_BODY));
    expect(r).toEqual({
      status: 409,
      body: { errors: { slot_index: 'Slot ini sudah dipakai karya lain.' } },
    });
    expect(admin.storageRemove).toHaveBeenCalledWith([
      VALID_BODY.model_path,
      VALID_BODY.poster_path,
    ]);
  });

  it('maps 23503 to category 422 and rolls back', async () => {
    const admin = makeApiClient({ role: 'admin' });
    admin.setInsertError({ code: '23503', message: 'foreign key violation' });
    const r = await createBooth(admin.client, JSON.stringify(VALID_BODY));
    expect(r).toEqual({
      status: 422,
      body: { errors: { category_id: 'Pilih kategori yang valid.' } },
    });
    expect(admin.storageRemove).toHaveBeenCalledTimes(1);
  });

  it('201 inserts with owner_id and public urls', async () => {
    const admin = makeApiClient({ role: 'admin' });
    const r = await createBooth(admin.client, JSON.stringify(VALID_BODY));
    expect(r.status).toBe(201);
    expect(admin.getLastInserted()).toMatchObject({
      owner_id: 'admin-1',
      model_url: expect.stringContaining(VALID_BODY.model_path),
      poster_url: expect.stringContaining(VALID_BODY.poster_path),
    });
    expect(admin.storageRemove).not.toHaveBeenCalled();
  });

  it('rollback never deletes paths outside models/ or posters/', async () => {
    const admin = makeApiClient({ role: 'admin' });
    await createBooth(
      admin.client,
      JSON.stringify({ ...VALID_BODY, title: '', model_path: 'other/secret.glb' })
    );
    expect(admin.storageRemove).toHaveBeenCalledWith([VALID_BODY.poster_path]);
  });

  it('PATCH with new assets removes old ones only after success', async () => {
    const admin = makeApiClient({ role: 'admin' });
    const r = await updateBooth(admin.client, 'b1', JSON.stringify(VALID_BODY));
    expect(r.status).toBe(200);
    expect(admin.storageRemove).toHaveBeenCalledWith([
      'models/admin-1/old.glb',
      'posters/admin-1/old.webp',
    ]);
  });
});

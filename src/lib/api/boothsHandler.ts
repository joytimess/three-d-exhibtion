import type { SupabaseClient } from '@supabase/supabase-js';
import { getAdminSession } from '@/lib/auth/admin';
import { STORAGE_BUCKET } from '@/lib/constants/exhibition';
import { BOOTH_SELECT_WITH_CATEGORY } from '@/lib/supabase/booths';
import { storagePathFromPublicUrl } from '@/lib/supabase/storagePaths';
import type { BoothStatus, BoothWithCategory, CategoryRef, Database } from '@/types/database';

export interface HandlerResult {
  status: number;
  body: unknown;
}

type RawBooth = Omit<BoothWithCategory, 'description' | 'category'> & {
  description: string | null;
  category?: CategoryRef | CategoryRef[] | null;
};

export function normalizeApiBooth(row: RawBooth): BoothWithCategory {
  const rawCat = row.category;
  const category = Array.isArray(rawCat) ? rawCat[0] ?? null : rawCat ?? null;
  return {
    ...row,
    description: row.description ?? '',
    category,
  };
}

export async function requireAdminApiSession(
  client: SupabaseClient<Database>
): Promise<{ ok: true; userId: string } | { ok: false; result: HandlerResult }> {
  const session = await getAdminSession(client);
  if (session.status === 'anonymous') {
    return {
      ok: false,
      result: {
        status: 401,
        body: { error: 'Sesi berakhir. Silakan masuk kembali.' },
      },
    };
  }
  if (session.status === 'forbidden') {
    return {
      ok: false,
      result: {
        status: 403,
        body: { error: 'Akses khusus Admin.' },
      },
    };
  }
  return { ok: true, userId: session.userId };
}

function isValidStatus(value: unknown): value is BoothStatus {
  return value === 'draft' || value === 'published';
}

export async function patchBoothStatus(
  client: SupabaseClient<Database>,
  id: string,
  body: unknown
): Promise<HandlerResult> {
  const auth = await requireAdminApiSession(client);
  if (!auth.ok) return auth.result;

  const statusVal =
    typeof body === 'object' && body !== null
      ? (body as Record<string, unknown>).status
      : undefined;

  if (!isValidStatus(statusVal)) {
    return {
      status: 422,
      body: { errors: { status: 'Status tidak valid.' } },
    };
  }

  const { data, error } = await client
    .from('booths')
    .update({ status: statusVal })
    .eq('id', id)
    .select(BOOTH_SELECT_WITH_CATEGORY)
    .maybeSingle();

  if (error) {
    return {
      status: 500,
      body: { error: 'Gagal memperbarui status karya.' },
    };
  }

  if (!data) {
    return {
      status: 404,
      body: { error: 'Karya tidak ditemukan.' },
    };
  }

  return {
    status: 200,
    body: { booth: normalizeApiBooth(data as unknown as RawBooth) },
  };
}

export async function deleteBooth(
  client: SupabaseClient<Database>,
  id: string
): Promise<HandlerResult> {
  const auth = await requireAdminApiSession(client);
  if (!auth.ok) return auth.result;

  const { data: existing, error: readError } = await client
    .from('booths')
    .select('id, model_url, poster_url')
    .eq('id', id)
    .maybeSingle();

  if (readError) {
    return {
      status: 500,
      body: { error: 'Gagal membaca data karya.' },
    };
  }

  if (!existing) {
    return {
      status: 404,
      body: { error: 'Karya tidak ditemukan.' },
    };
  }

  const { error: deleteError } = await client.from('booths').delete().eq('id', id);
  if (deleteError) {
    return {
      status: 500,
      body: { error: 'Gagal menghapus karya.' },
    };
  }

  const pathsToRemove = [
    storagePathFromPublicUrl(existing.model_url),
    storagePathFromPublicUrl(existing.poster_url),
  ].filter((p): p is string => p !== null);

  if (pathsToRemove.length > 0) {
    const { error: storageError } = await client.storage
      .from(STORAGE_BUCKET)
      .remove(pathsToRemove);
    if (storageError) {
      return {
        status: 200,
        body: { deleted: true, storageCleanup: 'partial' },
      };
    }
  }

  return {
    status: 200,
    body: { deleted: true, storageCleanup: 'complete' },
  };
}

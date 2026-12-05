import type { SupabaseClient } from '@supabase/supabase-js';
import { getAdminSession } from '@/lib/auth/admin';
import {
  MAX_MODEL_BYTES,
  MAX_POSTER_BYTES,
  STORAGE_BUCKET,
} from '@/lib/constants/exhibition';
import { BOOTH_SELECT_WITH_CATEGORY } from '@/lib/supabase/booths';
import { fetchCategories } from '@/lib/supabase/categories';
import {
  isValidManagedStoragePath,
  storagePathFromPublicUrl,
} from '@/lib/supabase/storagePaths';
import { validateBoothPayload } from '@/lib/validation/booth';
import type {
  BoothStatus,
  BoothUpdate,
  BoothWithCategory,
  CategoryRef,
  Database,
} from '@/types/database';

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

function extractUploadedPathsFromBody(body: unknown): string[] {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return [];
  }
  const obj = body as Record<string, unknown>;
  const paths: string[] = [];
  if (typeof obj.model_path === 'string' && obj.model_path.trim()) {
    paths.push(obj.model_path.trim());
  }
  if (typeof obj.poster_path === 'string' && obj.poster_path.trim()) {
    paths.push(obj.poster_path.trim());
  }
  return paths;
}

export async function rollbackUploads(
  client: SupabaseClient<Database>,
  paths: readonly string[]
): Promise<void> {
  const safePaths = paths.filter((p) => isValidManagedStoragePath(p));
  if (safePaths.length === 0) return;
  try {
    await client.storage.from(STORAGE_BUCKET).remove(safePaths);
  } catch {
    // Best-effort cleanup; never hide original error
  }
}

async function verifyStoredAsset(
  client: SupabaseClient<Database>,
  assetPath: string,
  kind: 'model' | 'poster',
  maxBytes: number
): Promise<string | null> {
  const lastSlash = assetPath.lastIndexOf('/');
  const folder = assetPath.slice(0, lastSlash);
  const fileName = assetPath.slice(lastSlash + 1);

  const { data, error } = await client.storage
    .from(STORAGE_BUCKET)
    .list(folder, { search: fileName });

  if (error || !data) {
    return kind === 'model'
      ? 'Berkas model tidak ditemukan di penyimpanan.'
      : 'Berkas poster tidak ditemukan di penyimpanan.';
  }

  const entry = data.find((item) => item.name === fileName);
  if (!entry) {
    return kind === 'model'
      ? 'Berkas model tidak ditemukan di penyimpanan.'
      : 'Berkas poster tidak ditemukan di penyimpanan.';
  }

  const size =
    typeof entry.metadata?.size === 'number' ? entry.metadata.size : null;
  if (size !== null && size > maxBytes) {
    const mb = (size / (1024 * 1024)).toFixed(2);
    return kind === 'model'
      ? `Ukuran file .glb melebihi batas maksimal 8 MB (${mb} MB).`
      : `Ukuran poster melebihi batas maksimal 3 MB (${mb} MB).`;
  }

  return null;
}

export async function createBooth(
  client: SupabaseClient<Database>,
  rawBody: string
): Promise<HandlerResult> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return {
      status: 400,
      body: { error: 'Format permintaan tidak valid.' },
    };
  }

  const candidatePaths = extractUploadedPathsFromBody(parsed);

  const auth = await requireAdminApiSession(client);
  if (!auth.ok) {
    await rollbackUploads(client, candidatePaths);
    return auth.result;
  }

  let categoryIds: Set<string>;
  try {
    const categories = await fetchCategories(client);
    categoryIds = new Set(categories.map((c) => c.id));
  } catch {
    await rollbackUploads(client, candidatePaths);
    return {
      status: 500,
      body: { error: 'Gagal memuat kategori.' },
    };
  }

  const validation = validateBoothPayload(parsed, {
    categoryIds,
    mode: 'create',
  });
  if (!validation.ok) {
    await rollbackUploads(client, candidatePaths);
    return {
      status: 422,
      body: { errors: validation.errors },
    };
  }

  const payload = validation.value;
  const assetErrors: Record<string, string> = {};

  const [modelErr, posterErr] = await Promise.all([
    verifyStoredAsset(client, payload.model_path, 'model', MAX_MODEL_BYTES),
    verifyStoredAsset(client, payload.poster_path, 'poster', MAX_POSTER_BYTES),
  ]);
  if (modelErr) assetErrors.model_path = modelErr;
  if (posterErr) assetErrors.poster_path = posterErr;

  if (Object.keys(assetErrors).length > 0) {
    await rollbackUploads(client, [payload.model_path, payload.poster_path]);
    return {
      status: 422,
      body: { errors: assetErrors },
    };
  }

  const modelUrl = client.storage
    .from(STORAGE_BUCKET)
    .getPublicUrl(payload.model_path).data.publicUrl;
  const posterUrl = client.storage
    .from(STORAGE_BUCKET)
    .getPublicUrl(payload.poster_path).data.publicUrl;

  const { data, error } = await client
    .from('booths')
    .insert({
      owner_id: auth.userId,
      title: payload.title,
      description: payload.description,
      category_id: payload.category_id,
      slot_index: payload.slot_index,
      interaction_type: payload.interaction_type,
      spin_axis: payload.spin_axis,
      default_rpm: payload.default_rpm,
      max_rpm: payload.max_rpm,
      status: payload.status,
      model_url: modelUrl,
      poster_url: posterUrl,
    })
    .select(BOOTH_SELECT_WITH_CATEGORY)
    .single();

  if (error || !data) {
    await rollbackUploads(client, [payload.model_path, payload.poster_path]);
    const code = (error as { code?: string } | null)?.code;
    if (code === '23505') {
      return {
        status: 409,
        body: { errors: { slot_index: 'Slot ini sudah dipakai karya lain.' } },
      };
    }
    if (code === '23503') {
      return {
        status: 422,
        body: { errors: { category_id: 'Pilih kategori yang valid.' } },
      };
    }
    return {
      status: 500,
      body: { error: 'Gagal menyimpan karya.' },
    };
  }

  return {
    status: 201,
    body: { booth: normalizeApiBooth(data as unknown as RawBooth) },
  };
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

export async function updateBooth(
  client: SupabaseClient<Database>,
  id: string,
  rawBody: string
): Promise<HandlerResult> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return {
      status: 400,
      body: { error: 'Format permintaan tidak valid.' },
    };
  }

  // Status-only toggle keeps M2 behavior
  if (
    typeof parsed === 'object' &&
    parsed !== null &&
    !Array.isArray(parsed) &&
    Object.keys(parsed).length === 1 &&
    'status' in parsed
  ) {
    return patchBoothStatus(client, id, parsed);
  }

  const candidatePaths = extractUploadedPathsFromBody(parsed);

  const auth = await requireAdminApiSession(client);
  if (!auth.ok) {
    await rollbackUploads(client, candidatePaths);
    return auth.result;
  }

  const { data: existing, error: readError } = await client
    .from('booths')
    .select('id, model_url, poster_url')
    .eq('id', id)
    .maybeSingle();

  if (readError) {
    await rollbackUploads(client, candidatePaths);
    return { status: 500, body: { error: 'Gagal membaca data karya.' } };
  }

  if (!existing) {
    await rollbackUploads(client, candidatePaths);
    return { status: 404, body: { error: 'Karya tidak ditemukan.' } };
  }

  let categoryIds: Set<string>;
  try {
    const categories = await fetchCategories(client);
    categoryIds = new Set(categories.map((c) => c.id));
  } catch {
    await rollbackUploads(client, candidatePaths);
    return { status: 500, body: { error: 'Gagal memuat kategori.' } };
  }

  const validation = validateBoothPayload(parsed, {
    categoryIds,
    mode: 'edit',
  });
  if (!validation.ok) {
    await rollbackUploads(client, candidatePaths);
    return { status: 422, body: { errors: validation.errors } };
  }

  const payload = validation.value;
  const assetErrors: Record<string, string> = {};

  if (payload.model_path) {
    const err = await verifyStoredAsset(
      client,
      payload.model_path,
      'model',
      MAX_MODEL_BYTES
    );
    if (err) assetErrors.model_path = err;
  }
  if (payload.poster_path) {
    const err = await verifyStoredAsset(
      client,
      payload.poster_path,
      'poster',
      MAX_POSTER_BYTES
    );
    if (err) assetErrors.poster_path = err;
  }

  if (Object.keys(assetErrors).length > 0) {
    await rollbackUploads(client, candidatePaths);
    return { status: 422, body: { errors: assetErrors } };
  }

  const patch: BoothUpdate = {
    title: payload.title,
    description: payload.description,
    category_id: payload.category_id,
    slot_index: payload.slot_index,
    interaction_type: payload.interaction_type,
    spin_axis: payload.spin_axis,
    default_rpm: payload.default_rpm,
    max_rpm: payload.max_rpm,
    status: payload.status,
  };

  if (payload.model_path) {
    patch.model_url = client.storage
      .from(STORAGE_BUCKET)
      .getPublicUrl(payload.model_path).data.publicUrl;
  }
  if (payload.poster_path) {
    patch.poster_url = client.storage
      .from(STORAGE_BUCKET)
      .getPublicUrl(payload.poster_path).data.publicUrl;
  }

  const { data, error } = await client
    .from('booths')
    .update(patch)
    .eq('id', id)
    .select(BOOTH_SELECT_WITH_CATEGORY)
    .maybeSingle();

  if (error || !data) {
    await rollbackUploads(client, candidatePaths);
    const code = (error as { code?: string } | null)?.code;
    if (code === '23505') {
      return {
        status: 409,
        body: { errors: { slot_index: 'Slot ini sudah dipakai karya lain.' } },
      };
    }
    if (code === '23503') {
      return {
        status: 422,
        body: { errors: { category_id: 'Pilih kategori yang valid.' } },
      };
    }
    return { status: 500, body: { error: 'Gagal menyimpan perubahan karya.' } };
  }

  // Only remove old assets after the DB update succeeds
  const oldPathsToRemove: string[] = [];
  if (payload.model_path) {
    const oldModel = storagePathFromPublicUrl(existing.model_url);
    if (oldModel && oldModel !== payload.model_path) {
      oldPathsToRemove.push(oldModel);
    }
  }
  if (payload.poster_path) {
    const oldPoster = storagePathFromPublicUrl(existing.poster_url);
    if (oldPoster && oldPoster !== payload.poster_path) {
      oldPathsToRemove.push(oldPoster);
    }
  }
  if (oldPathsToRemove.length > 0) {
    await rollbackUploads(client, oldPathsToRemove);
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

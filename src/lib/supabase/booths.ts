import type { SupabaseClient } from '@supabase/supabase-js';
import { STORAGE_BUCKET } from '@/lib/constants/exhibition';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { detectPosterExtension } from '@/lib/validation/upload';
import type { BoothWithCategory, CategoryRef, Database } from '@/types/database';

export const BOOTH_SELECT_WITH_CATEGORY =
  '*, category:categories(id, slug, name)' as const;

type RawBoothWithCategory = Omit<BoothWithCategory, 'description' | 'category'> & {
  description: string | null;
  category?: CategoryRef | CategoryRef[] | null;
};

function normalizeBoothRow(row: RawBoothWithCategory): BoothWithCategory {
  const rawCategory = row.category;
  const category = Array.isArray(rawCategory)
    ? rawCategory[0] ?? null
    : rawCategory ?? null;

  return {
    ...row,
    description: row.description ?? '',
    category,
  };
}

function resolveClient(
  client?: SupabaseClient<Database>
): SupabaseClient<Database> {
  return client ?? createBrowserSupabaseClient();
}

function generateAssetUuid(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatStorageError(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (
    lower.includes('quota') ||
    lower.includes('limit') ||
    lower.includes('payload too large') ||
    lower.includes('413') ||
    lower.includes('storage')
  ) {
    return 'Kuota penyimpanan server penuh atau ukuran berkas ditolak Storage. Silakan kompres berkas atau coba lagi nanti.';
  }
  return `Gagal mengunggah berkas ke Storage: ${rawMessage}`;
}

export async function fetchPublishedBooths(
  client?: SupabaseClient<Database>
): Promise<BoothWithCategory[]> {
  const supabase = resolveClient(client);
  const { data, error } = await supabase
    .from('booths')
    .select(BOOTH_SELECT_WITH_CATEGORY)
    .eq('status', 'published')
    .order('slot_index', { ascending: true });

  if (error) {
    throw new Error(`Gagal memuat daftar karya pameran: ${error.message}`);
  }

  return ((data ?? []) as unknown as RawBoothWithCategory[]).map(normalizeBoothRow);
}

export async function fetchAllBoothsForAdmin(
  client: SupabaseClient<Database>
): Promise<BoothWithCategory[]> {
  const { data, error } = await client
    .from('booths')
    .select(BOOTH_SELECT_WITH_CATEGORY)
    .order('updated_at', { ascending: false });

  if (error) {
    throw new Error(`Gagal memuat daftar karya dashboard: ${error.message}`);
  }

  return ((data ?? []) as unknown as RawBoothWithCategory[]).map(normalizeBoothRow);
}

export async function uploadBoothAssets(
  adminId: string,
  modelFile: File,
  posterFile: File,
  client?: SupabaseClient<Database>
): Promise<{
  modelPath: string;
  posterPath: string;
  modelUrl: string;
  posterUrl: string;
}> {
  const supabase = resolveClient(client);
  const assetId = generateAssetUuid();

  const posterHeader = new Uint8Array(
    await posterFile.slice(0, 12).arrayBuffer()
  );
  const posterExt = detectPosterExtension(posterHeader) ?? 'webp';

  const modelPath = `models/${adminId}/${assetId}.glb`;
  const posterPath = `posters/${adminId}/${assetId}.${posterExt}`;

  const { error: modelUploadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(modelPath, modelFile, {
      contentType: 'model/gltf-binary',
      cacheControl: '31536000',
      upsert: false,
    });

  if (modelUploadError) {
    throw new Error(formatStorageError(modelUploadError.message));
  }

  const posterMime =
    posterExt === 'png'
      ? 'image/png'
      : posterExt === 'jpg'
        ? 'image/jpeg'
        : 'image/webp';

  const { error: posterUploadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(posterPath, posterFile, {
      contentType: posterMime,
      cacheControl: '31536000',
      upsert: false,
    });

  if (posterUploadError) {
    await supabase.storage.from(STORAGE_BUCKET).remove([modelPath]);
    throw new Error(formatStorageError(posterUploadError.message));
  }

  const { data: modelPublic } = supabase.storage
    .from(STORAGE_BUCKET)
    .getPublicUrl(modelPath);
  const { data: posterPublic } = supabase.storage
    .from(STORAGE_BUCKET)
    .getPublicUrl(posterPath);

  return {
    modelPath,
    posterPath,
    modelUrl: modelPublic.publicUrl,
    posterUrl: posterPublic.publicUrl,
  };
}

export async function uploadSingleBoothAsset(
  adminId: string,
  kind: 'model' | 'poster',
  file: File,
  client?: SupabaseClient<Database>
): Promise<{ path: string; publicUrl: string }> {
  const supabase = resolveClient(client);
  const assetId = generateAssetUuid();

  if (kind === 'model') {
    const path = `models/${adminId}/${assetId}.glb`;
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(path, file, {
        contentType: 'model/gltf-binary',
        cacheControl: '31536000',
        upsert: false,
      });
    if (error) {
      throw new Error(formatStorageError(error.message));
    }
    const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
    return { path, publicUrl: data.publicUrl };
  }

  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const ext = detectPosterExtension(header) ?? 'webp';
  const mime =
    ext === 'png' ? 'image/png' : ext === 'jpg' ? 'image/jpeg' : 'image/webp';
  const path = `posters/${adminId}/${assetId}.${ext}`;
  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(path, file, {
      contentType: mime,
      cacheControl: '31536000',
      upsert: false,
    });
  if (error) {
    throw new Error(formatStorageError(error.message));
  }
  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
  return { path, publicUrl: data.publicUrl };
}

export async function rollbackClientUploads(
  paths: readonly string[],
  client?: SupabaseClient<Database>
): Promise<void> {
  const valid = paths.filter((p) => p.length > 0);
  if (valid.length === 0) return;
  try {
    const supabase = resolveClient(client);
    await supabase.storage.from(STORAGE_BUCKET).remove(valid);
  } catch {
    // Best-effort client cleanup
  }
}

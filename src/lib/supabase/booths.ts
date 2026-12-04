import type { SupabaseClient } from '@supabase/supabase-js';
import { STORAGE_BUCKET } from '@/lib/constants/exhibition';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { detectPosterExtension } from '@/lib/validation/upload';
import type { Booth, BoothInsert, Database } from '@/types/database';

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

export async function fetchApprovedBooths(
  client?: SupabaseClient<Database>
): Promise<Booth[]> {
  const supabase = resolveClient(client);
  const { data, error } = await supabase
    .from('booths')
    .select('*')
    .eq('status', 'approved')
    .order('slot_index', { ascending: true });

  if (error) {
    throw new Error(`Gagal memuat daftar karya pameran: ${error.message}`);
  }
  return data ?? [];
}

export async function fetchMyBooths(
  userId: string,
  client?: SupabaseClient<Database>
): Promise<Booth[]> {
  const supabase = resolveClient(client);
  const { data, error } = await supabase
    .from('booths')
    .select('*')
    .eq('owner_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Gagal memuat karya Anda: ${error.message}`);
  }
  return data ?? [];
}

export async function fetchPendingBooths(
  client?: SupabaseClient<Database>
): Promise<Booth[]> {
  const supabase = resolveClient(client);
  const { data, error } = await supabase
    .from('booths')
    .select('*')
    .eq('status', 'pending_review')
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(`Gagal memuat antrean kurasi: ${error.message}`);
  }
  return data ?? [];
}

export async function uploadBoothAssets(
  userId: string,
  modelFile: File,
  posterFile: File,
  client?: SupabaseClient<Database>
): Promise<{ modelUrl: string; posterUrl: string }> {
  const supabase = resolveClient(client);
  const assetId = generateAssetUuid();

  const posterHeader = new Uint8Array(
    await posterFile.slice(0, 12).arrayBuffer()
  );
  const posterExt = detectPosterExtension(posterHeader) ?? 'webp';

  const modelPath = `models/${userId}/${assetId}.glb`;
  const posterPath = `posters/${userId}/${assetId}.${posterExt}`;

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
    // Best-effort cleanup so no orphan GLB remains in storage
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
    modelUrl: modelPublic.publicUrl,
    posterUrl: posterPublic.publicUrl,
  };
}

export async function submitBooth(
  payload: BoothInsert,
  client?: SupabaseClient<Database>
): Promise<Booth> {
  const supabase = resolveClient(client);
  const { data, error } = await supabase
    .from('booths')
    .insert({
      ...payload,
      status: 'pending_review',
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(
      `Gagal menyimpan metadata karya: ${error?.message ?? 'Unknown error'}`
    );
  }
  return data;
}

export async function approveBooth(
  boothId: string,
  requestedSlot?: number,
  client?: SupabaseClient<Database>
): Promise<number> {
  const supabase = resolveClient(client);
  const { data, error } = await supabase.rpc('approve_booth', {
    p_booth_id: boothId,
    p_requested_slot: requestedSlot ?? null,
  });

  if (error || typeof data !== 'number') {
    throw new Error(
      `Gagal menyetujui karya: ${error?.message ?? 'Slot tidak valid'}`
    );
  }
  return data;
}

export async function rejectBooth(
  boothId: string,
  reason: string,
  client?: SupabaseClient<Database>
): Promise<void> {
  const supabase = resolveClient(client);
  const { error } = await supabase.rpc('reject_booth', {
    p_booth_id: boothId,
    p_reason: reason,
  });

  if (error) {
    throw new Error(`Gagal menolak karya: ${error.message}`);
  }
}

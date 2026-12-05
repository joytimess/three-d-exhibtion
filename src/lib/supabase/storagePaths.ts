import { STORAGE_BUCKET } from '@/lib/constants/exhibition';

const ALLOWED_PATH_RE =
  /^(?:models\/[A-Za-z0-9-]+\/[A-Za-z0-9-]+\.glb|posters\/[A-Za-z0-9-]+\/[A-Za-z0-9-]+\.(?:webp|png|jpg))$/;

export function isValidManagedStoragePath(path: string): boolean {
  return ALLOWED_PATH_RE.test(path);
}

export function storagePathFromPublicUrl(url: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const marker = `/storage/v1/object/public/${STORAGE_BUCKET}/`;
    const idx = parsed.pathname.indexOf(marker);
    if (idx === -1) return null;
    const rawPath = decodeURIComponent(
      parsed.pathname.slice(idx + marker.length)
    );
    return isValidManagedStoragePath(rawPath) ? rawPath : null;
  } catch {
    return null;
  }
}

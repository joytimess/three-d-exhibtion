import * as THREE from 'three';
import {
  MAX_MODEL_BYTES,
  MAX_MODEL_TRIS,
  MAX_POSTER_BYTES,
} from '@/lib/constants/exhibition';

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function detectPosterExtension(
  bytes: Uint8Array
): 'png' | 'jpg' | 'webp' | null {
  // PNG: 89 50 4E 47
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'png';
  }
  // JPEG: FF D8 FF
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return 'jpg';
  }
  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp';
  }
  return null;
}

export function hasValidMagicBytes(
  bytes: Uint8Array,
  kind: 'glb' | 'poster'
): boolean {
  if (kind === 'glb') {
    return (
      bytes.length >= 4 &&
      bytes[0] === 0x67 &&
      bytes[1] === 0x6c &&
      bytes[2] === 0x54 &&
      bytes[3] === 0x46
    );
  }
  return detectPosterExtension(bytes) !== null;
}

export function countObjectTriangles(root: THREE.Object3D): number {
  let triangles = 0;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) {
      return;
    }
    const geo = mesh.geometry;
    if (geo.index !== null) {
      triangles += Math.floor(geo.index.count / 3);
    } else if (geo.attributes.position) {
      triangles += Math.floor(geo.attributes.position.count / 3);
    }
  });
  return triangles;
}

export function validateGlbConstraints(
  sizeBytes: number,
  triangleCount: number,
  headerBytes: Uint8Array
): ValidationResult {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { valid: false, error: 'File .glb kosong atau tidak terbaca.' };
  }
  if (sizeBytes > MAX_MODEL_BYTES) {
    return {
      valid: false,
      error: `Ukuran file .glb melebihi batas maksimal 8 MB (${(
        sizeBytes /
        (1024 * 1024)
      ).toFixed(2)} MB).`,
    };
  }
  if (!hasValidMagicBytes(headerBytes, 'glb')) {
    return {
      valid: false,
      error:
        'Header file tidak valid. Pastikan file benar-benar berformat binary glTF (.glb).',
    };
  }
  if (!Number.isFinite(triangleCount) || triangleCount <= 0) {
    return {
      valid: false,
      error: 'Model .glb tidak memiliki geometri mesh yang valid.',
    };
  }
  if (triangleCount > MAX_MODEL_TRIS) {
    return {
      valid: false,
      error: `Jumlah poligon (${triangleCount.toLocaleString('id-ID')} tris) melebihi batas maksimal ${MAX_MODEL_TRIS.toLocaleString('id-ID')} triangles.`,
    };
  }
  return { valid: true };
}

export function validatePosterConstraints(
  sizeBytes: number,
  headerBytes: Uint8Array
): ValidationResult {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { valid: false, error: 'File poster kosong atau tidak terbaca.' };
  }
  if (sizeBytes > MAX_POSTER_BYTES) {
    return {
      valid: false,
      error: `Ukuran poster melebihi batas maksimal 3 MB (${(
        sizeBytes /
        (1024 * 1024)
      ).toFixed(2)} MB).`,
    };
  }
  if (!hasValidMagicBytes(headerBytes, 'poster')) {
    return {
      valid: false,
      error:
        'Format poster tidak valid. Gunakan gambar WebP, PNG, atau JPG asli.',
    };
  }
  return { valid: true };
}

export function readBlobAsArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file as ArrayBuffer'));
      }
    };
    reader.onerror = () =>
      reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsArrayBuffer(blob);
  });
}

export function sanitizePlainText(input: string, maxLength: number): string {
  const withoutScripts = input
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
  const withoutTags = withoutScripts
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();

  if (!Number.isFinite(maxLength) || maxLength <= 0) {
    return '';
  }
  return withoutTags.slice(0, Math.floor(maxLength)).trim();
}

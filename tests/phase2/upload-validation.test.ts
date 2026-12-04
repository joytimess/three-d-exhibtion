import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  MAX_MODEL_BYTES,
  MAX_MODEL_TRIS,
  MAX_POSTER_BYTES,
} from '@/lib/constants/exhibition';
import {
  countObjectTriangles,
  hasValidMagicBytes,
  sanitizePlainText,
  validateGlbConstraints,
  validatePosterConstraints,
} from '@/lib/validation/upload';

const GLB_HEADER = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0]);
const PNG_HEADER = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_HEADER = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const WEBP_HEADER = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);
const FAKE_TEXT_HEADER = new TextEncoder().encode('hello not a glb');

describe('Task 8: Client-Side Upload Validation & XSS Sanitization', () => {
  describe('hasValidMagicBytes', () => {
    it('accepts genuine glTF binary magic bytes and rejects disguised text files', () => {
      expect(hasValidMagicBytes(GLB_HEADER, 'glb')).toBe(true);
      expect(hasValidMagicBytes(FAKE_TEXT_HEADER, 'glb')).toBe(false);
      expect(hasValidMagicBytes(PNG_HEADER, 'glb')).toBe(false);
    });

    it('accepts genuine PNG, JPEG, and WebP headers for posters and rejects disguised files', () => {
      expect(hasValidMagicBytes(PNG_HEADER, 'poster')).toBe(true);
      expect(hasValidMagicBytes(JPEG_HEADER, 'poster')).toBe(true);
      expect(hasValidMagicBytes(WEBP_HEADER, 'poster')).toBe(true);
      expect(hasValidMagicBytes(FAKE_TEXT_HEADER, 'poster')).toBe(false);
      expect(hasValidMagicBytes(GLB_HEADER, 'poster')).toBe(false);
    });
  });

  describe('validateGlbConstraints', () => {
    it('accepts exact boundary values (8 MB and 80,000 triangles)', () => {
      const result = validateGlbConstraints(
        MAX_MODEL_BYTES,
        MAX_MODEL_TRIS,
        GLB_HEADER
      );
      expect(result.valid).toBe(true);
    });

    it('rejects files over 8 MB', () => {
      const result = validateGlbConstraints(
        MAX_MODEL_BYTES + 1,
        10_000,
        GLB_HEADER
      );
      expect(result.valid).toBe(false);
      expect(result.error).toBeTruthy();
    });

    it('rejects models exceeding 80,000 triangles', () => {
      const result = validateGlbConstraints(
        1024 * 1024,
        MAX_MODEL_TRIS + 1,
        GLB_HEADER
      );
      expect(result.valid).toBe(false);
      expect(result.error).toBeTruthy();
    });

    it('rejects disguised non-GLB files with invalid magic bytes', () => {
      const result = validateGlbConstraints(1024, 100, FAKE_TEXT_HEADER);
      expect(result.valid).toBe(false);
      expect(result.error).toBeTruthy();
    });
  });

  describe('validatePosterConstraints', () => {
    it('accepts valid poster within 3 MB and rejects oversized or invalid files', () => {
      expect(validatePosterConstraints(MAX_POSTER_BYTES, WEBP_HEADER).valid).toBe(
        true
      );
      expect(
        validatePosterConstraints(MAX_POSTER_BYTES + 1, WEBP_HEADER).valid
      ).toBe(false);
      expect(validatePosterConstraints(1024, FAKE_TEXT_HEADER).valid).toBe(false);
    });
  });

  describe('countObjectTriangles', () => {
    it('counts triangles accurately for both indexed and non-indexed BufferGeometries', () => {
      const group = new THREE.Group();

      // BoxGeometry is indexed: 6 faces * 2 triangles = 12 triangles
      const indexedBox = new THREE.BoxGeometry(1, 1, 1);
      group.add(new THREE.Mesh(indexedBox));

      // Non-indexed geometry: 9 vertices = 3 triangles
      const nonIndexed = new THREE.BufferGeometry();
      nonIndexed.setAttribute(
        'position',
        new THREE.BufferAttribute(new Float32Array(9 * 3), 3)
      );
      group.add(new THREE.Mesh(nonIndexed));

      expect(countObjectTriangles(group)).toBe(15);

      indexedBox.dispose();
      nonIndexed.dispose();
    });
  });

  describe('sanitizePlainText', () => {
    it('strips dangerous HTML/script tags and clamps length', () => {
      expect(
        sanitizePlainText('<script>alert(1)</script>Zoetrope <b>Pro</b>', 100)
      ).toBe('Zoetrope Pro');
      expect(sanitizePlainText('  Halo Dunia  ', 4)).toBe('Halo');
    });
  });
});

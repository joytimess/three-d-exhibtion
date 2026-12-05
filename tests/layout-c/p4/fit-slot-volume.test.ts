import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { fitGlbToSlotVolume, SLOT_SAFE_VOLUME_M } from '@/lib/three/normalize';

function boxModel(
  w: number,
  h: number,
  d: number,
  offset: [number, number, number] = [0, 0, 0]
): THREE.Group {
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshBasicMaterial()
  );
  mesh.position.set(...offset);
  root.add(mesh);
  return root;
}

describe('fitGlbToSlotVolume', () => {
  it('exposes the 0.65 x 0.85 x 0.65 m safe volume', () => {
    expect(SLOT_SAFE_VOLUME_M).toEqual({ x: 0.65, y: 0.85, z: 0.65 });
  });

  it('limits a tall model by height', () => {
    const root = boxModel(0.2, 3, 0.2);
    const fit = fitGlbToSlotVolume(root);

    expect(fit.size.y).toBeCloseTo(0.85, 6);
    expect(fit.size.x).toBeCloseTo((0.2 * 0.85) / 3, 6);
  });

  it('limits a wide model by x/z', () => {
    const root = boxModel(4, 1, 1);
    const fit = fitGlbToSlotVolume(root);

    expect(fit.size.x).toBeCloseTo(0.65, 6);
    expect(fit.size.y).toBeCloseTo(0.65 / 4, 6);
  });

  it('sits the bottom on y = 0 and centres x/z on the pivot', () => {
    const root = boxModel(1, 1, 1, [5, 2, -3]);
    fitGlbToSlotVolume(root);

    const box = new THREE.Box3().setFromObject(root);
    const centre = box.getCenter(new THREE.Vector3());
    expect(box.min.y).toBeCloseTo(0, 6);
    expect(centre.x).toBeCloseTo(0, 6);
    expect(centre.z).toBeCloseTo(0, 6);
  });

  it('fits a huge model inside the volume', () => {
    const root = boxModel(1000, 1000, 1000);
    const fit = fitGlbToSlotVolume(root);

    expect(fit.size.x).toBeLessThanOrEqual(0.65 + 1e-6);
    expect(fit.size.y).toBeLessThanOrEqual(0.85 + 1e-6);
    expect(fit.size.z).toBeLessThanOrEqual(0.65 + 1e-6);
  });

  it('fits a flat, poster-like model with zero depth without throwing', () => {
    const root = boxModel(1, 1, 0);
    const fit = fitGlbToSlotVolume(root);

    expect(fit.size.x).toBeCloseTo(0.65, 6);
    expect(Number.isFinite(fit.scale)).toBe(true);
  });

  it('throws for an empty object', () => {
    expect(() => fitGlbToSlotVolume(new THREE.Group())).toThrow(
      'Cannot normalize empty 3D object'
    );
  });

  it('is idempotent: a second call gives the same scale and position', () => {
    const root = boxModel(0.2, 3, 0.2, [5, 2, -3]);
    const first = fitGlbToSlotVolume(root);
    const pos = root.position.clone();

    const second = fitGlbToSlotVolume(root);

    expect(second.scale).toBeCloseTo(first.scale, 9);
    expect(root.position.x).toBeCloseTo(pos.x, 9);
    expect(root.position.y).toBeCloseTo(pos.y, 9);
    expect(root.position.z).toBeCloseTo(pos.z, 9);
  });
});

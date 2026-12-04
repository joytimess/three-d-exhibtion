import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  disposeMaterial,
  disposeObject3D,
  disposeTexture,
} from '@/lib/three/dispose';
import { normalizeGlbToPedestal } from '@/lib/three/normalize';

describe('Task 2: GLB Bounding-Box Normalizer & GPU Dispose', () => {
  describe('normalizeGlbToPedestal', () => {
    it('scales an oversized offset mesh down to 0.9m max dimension resting on y = 1.0m', () => {
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(100, 200, 50),
        new THREE.MeshStandardMaterial()
      );
      mesh.position.set(15, -30, 20);
      group.add(mesh);

      const result = normalizeGlbToPedestal(group);

      expect(result.scale).toBeCloseTo(0.9 / 200, 6);

      group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(group);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());

      expect(Math.max(size.x, size.y, size.z)).toBeCloseTo(0.9, 4);
      expect(box.min.y).toBeCloseTo(1.0, 4);
      expect(center.x).toBeCloseTo(0, 4);
      expect(center.z).toBeCloseTo(0, 4);

      disposeObject3D(group);
    });

    it('scales a tiny mesh up to 0.9m max dimension resting on y = 1.0m', () => {
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.002, 0.001, 0.001),
        new THREE.MeshStandardMaterial()
      );
      group.add(mesh);

      const result = normalizeGlbToPedestal(group);
      expect(result.scale).toBeCloseTo(0.9 / 0.002, 4);

      group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(group);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());

      expect(Math.max(size.x, size.y, size.z)).toBeCloseTo(0.9, 4);
      expect(box.min.y).toBeCloseTo(1.0, 4);
      expect(center.x).toBeCloseTo(0, 4);
      expect(center.z).toBeCloseTo(0, 4);

      disposeObject3D(group);
    });

    it('supports custom targetMaxDim and pedestalTopY for inspection viewer', () => {
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(2, 4, 2),
        new THREE.MeshBasicMaterial()
      );
      group.add(mesh);

      normalizeGlbToPedestal(group, 1.2, 0);
      group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(group);
      const size = box.getSize(new THREE.Vector3());

      expect(Math.max(size.x, size.y, size.z)).toBeCloseTo(1.2, 4);
      expect(box.min.y).toBeCloseTo(0, 4);

      disposeObject3D(group);
    });

    it('throws a controlled error on empty groups or zero-size geometry without producing NaN', () => {
      const emptyGroup = new THREE.Group();
      expect(() => normalizeGlbToPedestal(emptyGroup)).toThrow(
        'Cannot normalize empty 3D object'
      );
      expect(Number.isFinite(emptyGroup.scale.x)).toBe(true);

      const zeroGroup = new THREE.Group();
      zeroGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0, 0, 0)));
      expect(() => normalizeGlbToPedestal(zeroGroup)).toThrow(
        'Cannot normalize empty 3D object'
      );

      disposeObject3D(zeroGroup);
    });
  });

  describe('disposeObject3D / disposeMaterial / disposeTexture', () => {
    it('disposes geometries, single & array materials, textures, and sprites', () => {
      const root = new THREE.Group();

      const mapTex = new THREE.Texture();
      const normalTex = new THREE.Texture();
      const roughTex = new THREE.Texture();
      const metalTex = new THREE.Texture();
      const emissiveTex = new THREE.Texture();
      const aoTex = new THREE.Texture();
      const spriteTex = new THREE.Texture();

      const mapSpy = vi.spyOn(mapTex, 'dispose');
      const normalSpy = vi.spyOn(normalTex, 'dispose');
      const roughSpy = vi.spyOn(roughTex, 'dispose');
      const metalSpy = vi.spyOn(metalTex, 'dispose');
      const emissiveSpy = vi.spyOn(emissiveTex, 'dispose');
      const aoSpy = vi.spyOn(aoTex, 'dispose');
      const spriteTexSpy = vi.spyOn(spriteTex, 'dispose');

      const mat1 = new THREE.MeshStandardMaterial({
        map: mapTex,
        normalMap: normalTex,
        roughnessMap: roughTex,
      });
      const mat2 = new THREE.MeshStandardMaterial({
        metalnessMap: metalTex,
        emissiveMap: emissiveTex,
        aoMap: aoTex,
      });
      const mat1Spy = vi.spyOn(mat1, 'dispose');
      const mat2Spy = vi.spyOn(mat2, 'dispose');

      const geo = new THREE.BoxGeometry(1, 1, 1);
      const geoSpy = vi.spyOn(geo, 'dispose');
      const mesh = new THREE.Mesh(geo, [mat1, mat2]);

      const spriteMat = new THREE.SpriteMaterial({ map: spriteTex });
      const spriteMatSpy = vi.spyOn(spriteMat, 'dispose');
      const sprite = new THREE.Sprite(spriteMat);

      root.add(mesh, sprite);

      disposeObject3D(root);

      expect(geoSpy).toHaveBeenCalledTimes(1);
      expect(mat1Spy).toHaveBeenCalledTimes(1);
      expect(mat2Spy).toHaveBeenCalledTimes(1);
      expect(mapSpy).toHaveBeenCalledTimes(1);
      expect(normalSpy).toHaveBeenCalledTimes(1);
      expect(roughSpy).toHaveBeenCalledTimes(1);
      expect(metalSpy).toHaveBeenCalledTimes(1);
      expect(emissiveSpy).toHaveBeenCalledTimes(1);
      expect(aoSpy).toHaveBeenCalledTimes(1);
      expect(spriteMatSpy).toHaveBeenCalledTimes(1);
      expect(spriteTexSpy).toHaveBeenCalledTimes(1);
    });

    it('handles null and undefined inputs safely', () => {
      expect(() => disposeTexture(null)).not.toThrow();
      expect(() => disposeTexture(undefined)).not.toThrow();
      expect(() => disposeMaterial(null)).not.toThrow();
      expect(() => disposeMaterial(undefined)).not.toThrow();
    });
  });
});

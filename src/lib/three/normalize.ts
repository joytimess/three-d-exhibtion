import * as THREE from 'three';
import {
  NORMALIZED_MODEL_SIZE,
  PEDESTAL_HEIGHT,
} from '@/lib/constants/exhibition';

export interface NormalizeResult {
  scale: number;
  boundingSize: { x: number; y: number; z: number };
}

const MIN_VALID_DIMENSION = 1e-6;

export function normalizeGlbToPedestal(
  root: THREE.Object3D,
  targetMaxDim: number = NORMALIZED_MODEL_SIZE,
  pedestalTopY: number = PEDESTAL_HEIGHT
): NormalizeResult {
  root.position.set(0, 0, 0);
  root.scale.setScalar(1);
  root.updateMatrixWorld(true);

  const initialBox = new THREE.Box3().setFromObject(root);
  if (initialBox.isEmpty()) {
    throw new Error('Cannot normalize empty 3D object');
  }

  const initialSize = initialBox.getSize(new THREE.Vector3());
  const maxDim = Math.max(initialSize.x, initialSize.y, initialSize.z);

  if (!Number.isFinite(maxDim) || maxDim <= MIN_VALID_DIMENSION) {
    throw new Error('Cannot normalize empty 3D object');
  }

  const scale = targetMaxDim / maxDim;
  root.scale.setScalar(scale);
  root.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(root);
  const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
  const scaledSize = scaledBox.getSize(new THREE.Vector3());

  root.position.x -= scaledCenter.x;
  root.position.z -= scaledCenter.z;
  root.position.y += pedestalTopY - scaledBox.min.y;
  root.updateMatrixWorld(true);

  return {
    scale,
    boundingSize: {
      x: scaledSize.x,
      y: scaledSize.y,
      z: scaledSize.z,
    },
  };
}

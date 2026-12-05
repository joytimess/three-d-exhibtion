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

/** Safe volume a booth model may occupy on its Slot_Model pedestal, in metres. */
export const SLOT_SAFE_VOLUME_M = { x: 0.65, y: 0.85, z: 0.65 } as const;

export interface SlotFitResult {
  scale: number;
  size: { x: number; y: number; z: number };
}

/**
 * Uniformly scales a model to fit inside the slot safe volume, then moves it so
 * its bottom sits on y = 0 and its x/z centre sits on the origin. Dimensions
 * that are zero (flat, poster-like models) are ignored when choosing the scale.
 */
export function fitGlbToSlotVolume(
  root: THREE.Object3D,
  volume: { x: number; y: number; z: number } = SLOT_SAFE_VOLUME_M
): SlotFitResult {
  root.position.set(0, 0, 0);
  root.scale.setScalar(1);
  root.updateMatrixWorld(true);

  const initialBox = new THREE.Box3().setFromObject(root);
  if (initialBox.isEmpty()) {
    throw new Error('Cannot normalize empty 3D object');
  }

  const initialSize = initialBox.getSize(new THREE.Vector3());
  const ratios: number[] = [];
  for (const [dim, limit] of [
    [initialSize.x, volume.x],
    [initialSize.y, volume.y],
    [initialSize.z, volume.z],
  ] as const) {
    if (Number.isFinite(dim) && dim > MIN_VALID_DIMENSION) {
      ratios.push(limit / dim);
    }
  }
  if (ratios.length === 0) {
    throw new Error('Cannot normalize empty 3D object');
  }

  const scale = Math.min(...ratios);
  root.scale.setScalar(scale);
  root.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(root);
  const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
  const scaledSize = scaledBox.getSize(new THREE.Vector3());

  root.position.x -= scaledCenter.x;
  root.position.z -= scaledCenter.z;
  root.position.y -= scaledBox.min.y;
  root.updateMatrixWorld(true);

  return {
    scale,
    size: { x: scaledSize.x, y: scaledSize.y, z: scaledSize.z },
  };
}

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

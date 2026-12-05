import * as THREE from 'three';
import {
  BLENDER_NODE_NAMES,
  SITTING_EYE_HEIGHT,
  STANDING_EYE_HEIGHT,
} from '@/lib/constants/exhibition';
import {
  clampWalkBounds,
  type WalkBounds,
} from '@/lib/three/layoutC';

export interface SitPoseResult {
  position: [number, number, number];
  yaw: number;
  eyeHeight: number;
}

export interface StandPoseResult {
  position: [number, number, number];
  eyeHeight: number;
}

export const STAND_STEP_OUT_DISTANCE = 0.6 as const;

/** Seated camera at the absolute eye height (not seat.y + offset). */
export function computeSitPose(
  seatPos: [number, number, number],
  seatRotationY: number
): SitPoseResult {
  const safeYaw = Number.isFinite(seatRotationY) ? seatRotationY : 0;
  return {
    position: [seatPos[0], SITTING_EYE_HEIGHT, seatPos[2]],
    yaw: safeYaw,
    eyeHeight: SITTING_EYE_HEIGHT,
  };
}

export function computeStandPose(
  currentPos: [number, number, number],
  seatRotationY: number,
  walkBounds?: WalkBounds | null
): StandPoseResult {
  const safeYaw = Number.isFinite(seatRotationY) ? seatRotationY : 0;
  // Camera forward vector for YXZ Euler (0, yaw, 0) is (-sin(yaw), 0, -cos(yaw))
  const forwardX = -Math.sin(safeYaw);
  const forwardZ = -Math.cos(safeYaw);

  const rawX = currentPos[0] + forwardX * STAND_STEP_OUT_DISTANCE;
  const rawZ = currentPos[2] + forwardZ * STAND_STEP_OUT_DISTANCE;

  if (walkBounds) {
    const clamped = clampWalkBounds(rawX, rawZ, walkBounds);
    return {
      position: [clamped.x, STANDING_EYE_HEIGHT, clamped.z],
      eyeHeight: STANDING_EYE_HEIGHT,
    };
  }

  return {
    position: [rawX, STANDING_EYE_HEIGHT, rawZ],
    eyeHeight: STANDING_EYE_HEIGHT,
  };
}

export function findSeatAnchor(
  object: THREE.Object3D | null | undefined
): THREE.Object3D | null {
  let cursor: THREE.Object3D | null = object ?? null;
  while (cursor) {
    if (cursor.name && cursor.name.startsWith(BLENDER_NODE_NAMES.seatPrefix)) {
      return cursor;
    }
    cursor = cursor.parent;
  }
  return null;
}

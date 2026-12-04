import * as THREE from 'three';
import {
  BLENDER_NODE_NAMES,
  SITTING_EYE_HEIGHT,
  STANDING_EYE_HEIGHT,
} from '@/lib/constants/exhibition';
import { clampWalkBounds } from '@/lib/three/navigation';

export interface SitPoseResult {
  position: [number, number, number];
  yaw: number;
  eyeHeight: number;
}

export interface StandPoseResult {
  position: [number, number, number];
  eyeHeight: number;
}

export interface ResolvedSeatHit extends SitPoseResult {
  seatId: string;
}

export const STAND_STEP_OUT_DISTANCE = 0.6 as const;

const scratchWorldPos = new THREE.Vector3();
const scratchWorldQuat = new THREE.Quaternion();
const scratchEuler = new THREE.Euler(0, 0, 0, 'YXZ');

export function computeSitPose(
  seatPos: [number, number, number],
  seatRotationY: number
): SitPoseResult {
  const safeYaw = Number.isFinite(seatRotationY) ? seatRotationY : 0;
  return {
    position: [seatPos[0], seatPos[1] + SITTING_EYE_HEIGHT, seatPos[2]],
    yaw: safeYaw,
    eyeHeight: SITTING_EYE_HEIGHT,
  };
}

export function computeStandPose(
  currentPos: [number, number, number],
  seatRotationY: number,
  segmentCount?: number
): StandPoseResult {
  const safeYaw = Number.isFinite(seatRotationY) ? seatRotationY : 0;
  // Camera forward vector for YXZ Euler (0, yaw, 0) is (-sin(yaw), 0, -cos(yaw))
  const forwardX = -Math.sin(safeYaw);
  const forwardZ = -Math.cos(safeYaw);

  const rawX = currentPos[0] + forwardX * STAND_STEP_OUT_DISTANCE;
  const rawZ = currentPos[2] + forwardZ * STAND_STEP_OUT_DISTANCE;

  if (typeof segmentCount === 'number' && Number.isFinite(segmentCount)) {
    const clamped = clampWalkBounds(rawX, rawZ, segmentCount);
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

function isBlockingNonSeatObject(obj: THREE.Object3D): boolean {
  let cursor: THREE.Object3D | null = obj;
  while (cursor) {
    const name = cursor.name;
    if (
      name === BLENDER_NODE_NAMES.colliderWall ||
      name === BLENDER_NODE_NAMES.navFloor ||
      name.startsWith(BLENDER_NODE_NAMES.waypointPrefix) ||
      name.startsWith('Slot_Model_') ||
      name.startsWith('Slot_Poster_')
    ) {
      return true;
    }
    cursor = cursor.parent;
  }
  return false;
}

export function resolveSeatClickHit(
  intersections: Array<{ object: THREE.Object3D; distance: number }>
): ResolvedSeatHit | null {
  if (intersections.length === 0) {
    return null;
  }

  const sorted = [...intersections].sort((a, b) => a.distance - b.distance);

  for (const hit of sorted) {
    const seatAnchor = findSeatAnchor(hit.object);
    if (seatAnchor) {
      seatAnchor.getWorldPosition(scratchWorldPos);
      seatAnchor.getWorldQuaternion(scratchWorldQuat);
      scratchEuler.setFromQuaternion(scratchWorldQuat, 'YXZ');

      const sitPose = computeSitPose(
        [scratchWorldPos.x, scratchWorldPos.y, scratchWorldPos.z],
        scratchEuler.y
      );
      return {
        seatId: seatAnchor.name,
        ...sitPose,
      };
    }

    if (isBlockingNonSeatObject(hit.object)) {
      return null;
    }
  }

  return null;
}

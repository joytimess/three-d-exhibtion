import {
  BLENDER_NODE_NAMES,
  STANDING_EYE_HEIGHT,
} from '@/lib/constants/exhibition';
import {
  isColliderWallNodeName,
  isNavFloorNodeName,
} from '@/lib/three/blenderContract';
import { calculateEndCapZ } from '@/lib/three/layout';

export interface RayHitInfo {
  objectName: string;
  point: { x: number; y: number; z: number };
  distance: number;
}

const CORRIDOR_HALF_BOUND_X = 2.6;
const LOBBY_MAX_Z = 7.2;
const END_CAP_MARGIN_Z = 0.8;

export function clampWalkBounds(
  x: number,
  z: number,
  segmentCount: number
): { x: number; z: number } {
  const endCapZ = calculateEndCapZ(segmentCount);
  const minZ = endCapZ + END_CAP_MARGIN_Z;
  const clampedX = Math.min(CORRIDOR_HALF_BOUND_X, Math.max(-CORRIDOR_HALF_BOUND_X, x));
  const clampedZ = Math.min(LOBBY_MAX_Z, Math.max(minZ, z));
  return { x: clampedX, z: clampedZ };
}

function isWalkableHitName(name: string): boolean {
  return (
    isNavFloorNodeName(name) ||
    name.startsWith(BLENDER_NODE_NAMES.waypointPrefix)
  );
}

function isBlockingHitName(name: string): boolean {
  if (isColliderWallNodeName(name) || name === 'Gallery_Sofa_Visual') {
    return true;
  }
  if (
    name.startsWith('Slot_Model_') ||
    name.startsWith('Slot_Poster_') ||
    name.startsWith(BLENDER_NODE_NAMES.seatPrefix)
  ) {
    return true;
  }
  return false;
}

export function resolveWalkClickTarget(
  hits: RayHitInfo[],
  segmentCount: number,
  eyeHeight: number = STANDING_EYE_HEIGHT
): [number, number, number] | null {
  if (hits.length === 0) {
    return null;
  }

  const sorted = [...hits].sort((a, b) => a.distance - b.distance);

  for (const hit of sorted) {
    if (!hit.objectName) {
      continue;
    }
    if (isBlockingHitName(hit.objectName)) {
      return null;
    }
    if (isWalkableHitName(hit.objectName)) {
      const clamped = clampWalkBounds(hit.point.x, hit.point.z, segmentCount);
      return [clamped.x, eyeHeight, clamped.z];
    }
  }

  return null;
}

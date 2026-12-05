import {
  BLENDER_NODE_NAMES,
  STANDING_EYE_HEIGHT,
} from '@/lib/constants/exhibition';
import {
  isColliderWallNodeName,
  isNavFloorNodeName,
} from '@/lib/three/blenderContract';
import {
  clampWalkBounds,
  DEFAULT_LAYOUT_C_WALK_BOUNDS,
  type WalkBounds,
} from '@/lib/three/layoutC';

export { clampWalkBounds };

export interface RayHitInfo {
  objectName: string;
  point: { x: number; y: number; z: number };
  distance: number;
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
  bounds: WalkBounds | null = DEFAULT_LAYOUT_C_WALK_BOUNDS,
  eyeHeight: number = STANDING_EYE_HEIGHT
): [number, number, number] | null {
  if (hits.length === 0) {
    return null;
  }

  const effectiveBounds = bounds ?? DEFAULT_LAYOUT_C_WALK_BOUNDS;
  const sorted = [...hits].sort((a, b) => a.distance - b.distance);

  for (const hit of sorted) {
    if (!hit.objectName) {
      continue;
    }
    if (isBlockingHitName(hit.objectName)) {
      return null;
    }
    if (isWalkableHitName(hit.objectName)) {
      const clamped = clampWalkBounds(hit.point.x, hit.point.z, effectiveBounds);
      return [clamped.x, eyeHeight, clamped.z];
    }
  }

  return null;
}

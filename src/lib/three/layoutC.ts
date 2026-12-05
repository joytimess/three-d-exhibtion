import * as THREE from 'three';
import {
  MAX_EXHIBITION_SLOTS,
  STANDING_EYE_HEIGHT,
} from '@/lib/constants/exhibition';
import { isNavFloorNodeName } from '@/lib/three/blenderContract';

export interface SlotAnchor {
  slotIndex: number;
  position: [number, number, number];
  yaw: number;
  posterPosition: [number, number, number];
  posterYaw: number;
}

export interface WalkBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface RuntimeWaypoint {
  name: string;
  position: [number, number, number];
}

export type DistanceLoadZone = 'active' | 'placeholder' | 'unloaded';

export const BOOTH_ACTIVE_RADIUS_M = 14 as const;
export const BOOTH_PLACEHOLDER_RADIUS_M = 22 as const;
export const WALK_BOUNDS_INSET_M = 0.3 as const;
export const FRONT_OF_SLOT_OFFSET_M = 1.8 as const;

export const DEFAULT_LAYOUT_C_WALK_BOUNDS: WalkBounds = {
  minX: -12,
  maxX: 12,
  minZ: -24,
  maxZ: 24,
};

const SLOT_MODEL_RE = /^Slot_Model_(\d{2})$/;
const SLOT_POSTER_RE = /^Slot_Poster_(\d{2})$/;

const scratchPos = new THREE.Vector3();
const scratchQuat = new THREE.Quaternion();
const scratchEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const scratchBox = new THREE.Box3();
const scratchUnionBox = new THREE.Box3();

export function extractLayoutCAnchors(root: THREE.Object3D): {
  slots: SlotAnchor[];
  walkBounds: WalkBounds;
} {
  root.updateMatrixWorld(true);

  const models = new Map<
    number,
    { position: [number, number, number]; yaw: number }
  >();
  const posters = new Map<
    number,
    { position: [number, number, number]; yaw: number }
  >();

  scratchUnionBox.makeEmpty();
  let foundNavFloor = false;

  root.traverse((obj) => {
    if (!obj.name) return;

    const modelMatch = SLOT_MODEL_RE.exec(obj.name);
    if (modelMatch) {
      const idx = Number(modelMatch[1]) - 1;
      if (idx >= 0 && idx < MAX_EXHIBITION_SLOTS) {
        obj.getWorldPosition(scratchPos);
        obj.getWorldQuaternion(scratchQuat);
        scratchEuler.setFromQuaternion(scratchQuat, 'YXZ');
        models.set(idx, {
          position: [scratchPos.x, scratchPos.y, scratchPos.z],
          yaw: scratchEuler.y,
        });
      }
      return;
    }

    const posterMatch = SLOT_POSTER_RE.exec(obj.name);
    if (posterMatch) {
      const idx = Number(posterMatch[1]) - 1;
      if (idx >= 0 && idx < MAX_EXHIBITION_SLOTS) {
        obj.getWorldPosition(scratchPos);
        obj.getWorldQuaternion(scratchQuat);
        scratchEuler.setFromQuaternion(scratchQuat, 'YXZ');
        posters.set(idx, {
          position: [scratchPos.x, scratchPos.y, scratchPos.z],
          yaw: scratchEuler.y,
        });
      }
      return;
    }

    if (isNavFloorNodeName(obj.name)) {
      scratchBox.setFromObject(obj);
      if (!scratchBox.isEmpty()) {
        scratchUnionBox.union(scratchBox);
        foundNavFloor = true;
      }
    }
  });

  const slots: SlotAnchor[] = Array.from(models.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([slotIndex, m]) => {
      const p = posters.get(slotIndex);
      return {
        slotIndex,
        position: m.position,
        yaw: m.yaw,
        posterPosition: p
          ? p.position
          : [m.position[0], m.position[1] + 1.1, m.position[2]],
        posterYaw: p ? p.yaw : m.yaw,
      };
    });

  let walkBounds: WalkBounds = DEFAULT_LAYOUT_C_WALK_BOUNDS;
  if (foundNavFloor && !scratchUnionBox.isEmpty()) {
    const minX = scratchUnionBox.min.x + WALK_BOUNDS_INSET_M;
    const maxX = scratchUnionBox.max.x - WALK_BOUNDS_INSET_M;
    const minZ = scratchUnionBox.min.z + WALK_BOUNDS_INSET_M;
    const maxZ = scratchUnionBox.max.z - WALK_BOUNDS_INSET_M;
    walkBounds = {
      minX: Math.min(minX, maxX),
      maxX: Math.max(minX, maxX),
      minZ: Math.min(minZ, maxZ),
      maxZ: Math.max(minZ, maxZ),
    };
  }

  return { slots, walkBounds };
}

export function clampWalkBounds(
  x: number,
  z: number,
  bounds: WalkBounds
): { x: number; z: number } {
  return {
    x: Math.min(bounds.maxX, Math.max(bounds.minX, x)),
    z: Math.min(bounds.maxZ, Math.max(bounds.minZ, z)),
  };
}

export function computeFrontOfSlotPose(anchor: SlotAnchor): {
  position: [number, number, number];
  yaw: number;
} {
  // Slot local +Z points outward into the room: world forward = (sin(yaw), 0, cos(yaw))
  const frontX = anchor.position[0] + Math.sin(anchor.yaw) * FRONT_OF_SLOT_OFFSET_M;
  const frontZ = anchor.position[2] + Math.cos(anchor.yaw) * FRONT_OF_SLOT_OFFSET_M;
  // Camera forward for YXZ (0, camYaw, 0) is (-sin(camYaw), 0, -cos(camYaw));
  // facing back toward the slot matches camYaw = anchor.yaw
  return {
    position: [frontX, STANDING_EYE_HEIGHT, frontZ],
    yaw: anchor.yaw,
  };
}

export function buildRuntimeWaypoints(slots: readonly SlotAnchor[]): RuntimeWaypoint[] {
  return slots.map((slot) => {
    const pose = computeFrontOfSlotPose(slot);
    const num = String(slot.slotIndex + 1).padStart(2, '0');
    return {
      name: `Waypoint_Slot_${num}`,
      position: [pose.position[0], 0.02, pose.position[2]],
    };
  });
}

export function getBoothLoadZoneByDistance(distanceM: number): DistanceLoadZone {
  if (!Number.isFinite(distanceM) || distanceM < 0) {
    return 'unloaded';
  }
  if (distanceM <= BOOTH_ACTIVE_RADIUS_M) {
    return 'active';
  }
  if (distanceM <= BOOTH_PLACEHOLDER_RADIUS_M) {
    return 'placeholder';
  }
  return 'unloaded';
}

export function distanceXZ(
  a: readonly [number, number, number],
  b: readonly [number, number, number]
): number {
  return Math.hypot(a[0] - b[0], a[2] - b[2]);
}

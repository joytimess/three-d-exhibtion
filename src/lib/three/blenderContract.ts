import * as THREE from 'three';
import { BLENDER_NODE_NAMES } from '@/lib/constants/exhibition';

export type ArchitectureModuleKind =
  | 'start_lobby'
  | 'gallery_segment'
  | 'end_cap';

export interface ModuleValidationResult {
  valid: boolean;
  missingNodes: string[];
}

export interface AnchorTransform {
  position: [number, number, number];
  rotationY: number;
}

export interface NamedAnchorTransform extends AnchorTransform {
  id: string;
}

export interface NamedWaypointAnchor {
  id: string;
  position: [number, number, number];
}

export interface ExtractedSegmentAnchors {
  slotModels: Record<string, AnchorTransform>;
  slotPosters: Record<string, AnchorTransform>;
  seats: NamedAnchorTransform[];
  waypoints: NamedWaypointAnchor[];
}

export const ARCHITECTURE_MODULE_URLS: Record<ArchitectureModuleKind, string> = {
  start_lobby: '/models/architecture/start_lobby.glb',
  gallery_segment: '/models/architecture/gallery_segment.glb',
  end_cap: '/models/architecture/end_cap.glb',
};

const SLOT_MODEL_SET = new Set<string>(BLENDER_NODE_NAMES.slotModels);
const SLOT_POSTER_SET = new Set<string>(BLENDER_NODE_NAMES.slotPosters);

function normalizeZero(value: number): number {
  return Object.is(value, -0) ? 0 : value;
}

export function isNavFloorNodeName(name: string): boolean {
  const base = BLENDER_NODE_NAMES.navFloor;
  return (
    name === base ||
    name.startsWith(`${base}.`) ||
    name.startsWith(`${base}_`)
  );
}

export function isColliderWallNodeName(name: string): boolean {
  const base = BLENDER_NODE_NAMES.colliderWall;
  return (
    name === base ||
    name.startsWith(`${base}.`) ||
    name.startsWith(`${base}_`)
  );
}

export function validateNodeNamesForKind(
  nodeNames: Iterable<string>,
  kind: ArchitectureModuleKind
): ModuleValidationResult {
  const names = Array.from(nodeNames).filter(
    (n): n is string => typeof n === 'string' && n.length > 0
  );
  const exactSet = new Set(names);
  const hasNavFloor = names.some(isNavFloorNodeName);
  const hasColliderWall = names.some(isColliderWallNodeName);
  const hasWaypoint = names.some((n) =>
    n.startsWith(BLENDER_NODE_NAMES.waypointPrefix)
  );

  const missingNodes: string[] = [];

  if (kind === 'gallery_segment') {
    for (const slotName of BLENDER_NODE_NAMES.slotModels) {
      if (!exactSet.has(slotName)) {
        missingNodes.push(slotName);
      }
    }
    for (const posterName of BLENDER_NODE_NAMES.slotPosters) {
      if (!exactSet.has(posterName)) {
        missingNodes.push(posterName);
      }
    }
    if (!hasNavFloor) {
      missingNodes.push(BLENDER_NODE_NAMES.navFloor);
    }
    if (!hasColliderWall) {
      missingNodes.push(BLENDER_NODE_NAMES.colliderWall);
    }
    if (!hasWaypoint) {
      missingNodes.push(`${BLENDER_NODE_NAMES.waypointPrefix}*`);
    }
  } else if (kind === 'start_lobby') {
    if (!hasNavFloor) {
      missingNodes.push(BLENDER_NODE_NAMES.navFloor);
    }
    if (!hasColliderWall) {
      missingNodes.push(BLENDER_NODE_NAMES.colliderWall);
    }
    if (!hasWaypoint) {
      missingNodes.push(`${BLENDER_NODE_NAMES.waypointPrefix}*`);
    }
  } else if (kind === 'end_cap') {
    if (!hasColliderWall) {
      missingNodes.push(BLENDER_NODE_NAMES.colliderWall);
    }
  }

  return {
    valid: missingNodes.length === 0,
    missingNodes,
  };
}

export function validateBlenderModule(
  root: THREE.Object3D,
  kind: ArchitectureModuleKind
): ModuleValidationResult {
  const names: string[] = [];
  root.traverse((obj) => {
    if (obj.name) {
      names.push(obj.name);
    }
  });
  return validateNodeNamesForKind(names, kind);
}

export function extractSegmentAnchors(
  root: THREE.Object3D
): ExtractedSegmentAnchors {
  root.updateWorldMatrix(true, true);

  const slotModels: Record<string, AnchorTransform> = {};
  const slotPosters: Record<string, AnchorTransform> = {};
  const seats: NamedAnchorTransform[] = [];
  const waypoints: NamedWaypointAnchor[] = [];

  const worldPos = new THREE.Vector3();
  const worldQuat = new THREE.Quaternion();
  const worldEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  root.traverse((obj) => {
    const name = obj.name;
    if (!name) {
      return;
    }

    if (SLOT_MODEL_SET.has(name)) {
      obj.getWorldPosition(worldPos);
      obj.getWorldQuaternion(worldQuat);
      worldEuler.setFromQuaternion(worldQuat, 'YXZ');
      slotModels[name] = {
        position: [
          normalizeZero(worldPos.x),
          normalizeZero(worldPos.y),
          normalizeZero(worldPos.z),
        ],
        rotationY: normalizeZero(worldEuler.y),
      };
      return;
    }

    if (SLOT_POSTER_SET.has(name)) {
      obj.getWorldPosition(worldPos);
      obj.getWorldQuaternion(worldQuat);
      worldEuler.setFromQuaternion(worldQuat, 'YXZ');
      slotPosters[name] = {
        position: [
          normalizeZero(worldPos.x),
          normalizeZero(worldPos.y),
          normalizeZero(worldPos.z),
        ],
        rotationY: normalizeZero(worldEuler.y),
      };
      return;
    }

    if (name.startsWith(BLENDER_NODE_NAMES.seatPrefix)) {
      obj.getWorldPosition(worldPos);
      obj.getWorldQuaternion(worldQuat);
      worldEuler.setFromQuaternion(worldQuat, 'YXZ');
      seats.push({
        id: name,
        position: [
          normalizeZero(worldPos.x),
          normalizeZero(worldPos.y),
          normalizeZero(worldPos.z),
        ],
        rotationY: normalizeZero(worldEuler.y),
      });
      return;
    }

    if (name.startsWith(BLENDER_NODE_NAMES.waypointPrefix)) {
      obj.getWorldPosition(worldPos);
      waypoints.push({
        id: name,
        position: [
          normalizeZero(worldPos.x),
          normalizeZero(worldPos.y),
          normalizeZero(worldPos.z),
        ],
      });
    }
  });

  seats.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
  waypoints.sort((a, b) =>
    a.id.localeCompare(b.id, undefined, { numeric: true })
  );

  return {
    slotModels,
    slotPosters,
    seats,
    waypoints,
  };
}

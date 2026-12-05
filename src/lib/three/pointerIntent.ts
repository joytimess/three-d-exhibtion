import type * as THREE from 'three';
import {
  isColliderWallNodeName,
  isNavFloorNodeName,
} from '@/lib/three/blenderContract';
import {
  HERO_NODE_NAMES,
  type SeatNodeId,
  isSeatNodeId,
} from '@/lib/three/layoutCContract';

/** Hits this low are floor-level visuals (wood/carpet on top of Nav_Floor). */
export const FLOOR_LEVEL_MAX_Y_M = 0.05;

export type PointerIntent =
  | { kind: 'seat'; seatId: SeatNodeId }
  | { kind: 'floor'; x: number; z: number }
  | { kind: 'booth'; boothId: string; target: 'poster' | 'model' }
  | { kind: 'hero' }
  | { kind: 'none' };

export interface IntentHit {
  object: THREE.Object3D;
  point: THREE.Vector3;
  distance: number;
}

const NONE: PointerIntent = { kind: 'none' };
const PASS_THROUGH = null;

/**
 * Classify one hit. `null` means "ignore this hit and keep looking";
 * a PointerIntent (including `none`) ends the search.
 */
function classify(hit: IntentHit): PointerIntent | null {
  const obj = hit.object;

  // 1. Ignored helpers (footprint marker, pedestal labels) never block a pick.
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
    if (o.userData?.raycastIgnore === true) return PASS_THROUGH;
  }

  // 2. Seats: a pick volume with a valid seatId, or any ancestor named after a seat.
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
    if (o.userData?.interactable === 'seat' && isSeatNodeId(o.userData.seatId)) {
      return { kind: 'seat', seatId: o.userData.seatId };
    }
    if (isSeatNodeId(o.name)) return { kind: 'seat', seatId: o.name };
  }

  // 3. Booth poster / model.
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
    const ud = o.userData;
    if (
      (ud?.interactable === 'poster' || ud?.interactable === 'model') &&
      typeof ud.boothId === 'string'
    ) {
      return { kind: 'booth', boothId: ud.boothId, target: ud.interactable };
    }
  }

  // 4. Hero collider.
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
    if (o.userData?.interactable === 'hero' || o.name === HERO_NODE_NAMES.collider) {
      return { kind: 'hero' };
    }
  }

  // 5. Walkable floor and waypoints.
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
    if (isNavFloorNodeName(o.name) || o.name.startsWith('Waypoint_')) {
      return { kind: 'floor', x: hit.point.x, z: hit.point.z };
    }
  }

  // 6. Collision walls block everything behind them.
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
    if (isColliderWallNodeName(o.name)) return NONE;
  }

  // 7. Other meshes: floor-level visuals pass through; anything taller blocks.
  if (hit.point.y <= FLOOR_LEVEL_MAX_Y_M) return PASS_THROUGH;
  return NONE;
}

/**
 * The single rule that decides what a click or tap means. Hits are walked
 * nearest-first; the first one that classifies to an intent wins.
 */
export function resolvePointerIntent(hits: readonly IntentHit[]): PointerIntent {
  for (const hit of hits) {
    const intent = classify(hit);
    if (intent !== PASS_THROUGH) return intent;
  }
  return NONE;
}

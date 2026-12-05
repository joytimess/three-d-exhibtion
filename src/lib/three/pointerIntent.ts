import type * as THREE from 'three';
import {
  isColliderWallNodeName,
  isNavFloorNodeName,
} from '@/lib/three/blenderContract';
import {
  HERO_NODE_NAMES,
  SEAT_FURNITURE_NODE_NAMES,
  type SeatNodeId,
  isSeatNodeId,
} from '@/lib/three/layoutCContract';

/** Hits this low are floor-level visuals (wood/carpet on top of Nav_Floor). */
export const FLOOR_LEVEL_MAX_Y_M = 0.05;
/**
 * Furniture colliders in `Collider_Wall` enclose seats, pedestals and the Hero
 * plinth. When a ray clips `Collider_Wall` first, peek up to this depth for a
 * seat/hero/booth target directly inside it (never a floor behind a room wall).
 */
export const COLLIDER_INTERACTABLE_PEEK_M = 1.05;

const HERO_PICK_NODE_NAMES: ReadonlySet<string> = new Set([
  HERO_NODE_NAMES.collider,
  HERO_NODE_NAMES.statue,
  HERO_NODE_NAMES.slot,
  'Joseph_Plateau_Bust',
  'Joseph_Socle',
  'OBJ_Hero_Nameplate_Text',
  'OBJ_Hero_Pedestal_H1',
]);

const SEAT_FURNITURE_NAMES: ReadonlySet<string> = new Set(
  Object.values(SEAT_FURNITURE_NODE_NAMES)
);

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

function isColliderHit(obj: THREE.Object3D): boolean {
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
    if (isColliderWallNodeName(o.name)) return true;
  }
  return false;
}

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

  // 4. Hero statue, bust, socle, nameplate, or collider.
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
    if (o.userData?.interactable === 'hero' || HERO_PICK_NODE_NAMES.has(o.name)) {
      return { kind: 'hero' };
    }
  }

  // 5. Visual seating furniture passes through to the seat pick volumes inside it.
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
    if (SEAT_FURNITURE_NAMES.has(o.name)) {
      return PASS_THROUGH;
    }
  }

  // 6. Walkable floor and waypoints.
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
    if (isNavFloorNodeName(o.name) || o.name.startsWith('Waypoint_')) {
      return { kind: 'floor', x: hit.point.x, z: hit.point.z };
    }
  }

  // 7. Collision walls block everything behind them (handled specially in loop for close interactables).
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
    if (isColliderWallNodeName(o.name)) return NONE;
  }

  // 8. Other meshes: floor-level visuals pass through; anything taller blocks.
  if (hit.point.y <= FLOOR_LEVEL_MAX_Y_M) return PASS_THROUGH;
  return NONE;
}

/**
 * The single rule that decides what a click or tap means. Hits are walked
 * nearest-first; the first one that classifies to an intent wins.
 */
export function resolvePointerIntent(hits: readonly IntentHit[]): PointerIntent {
  for (let i = 0; i < hits.length; i += 1) {
    const hit = hits[i];
    const intent = classify(hit);
    if (intent === PASS_THROUGH) continue;

    // When a furniture/pedestal collider in `Collider_Wall` sits directly in
    // front of a seat pick volume, hero statue, or booth, let that close
    // interactable win. Floors behind a wall stay blocked.
    if (intent.kind === 'none' && isColliderHit(hit.object)) {
      for (let j = i + 1; j < hits.length; j += 1) {
        const nextHit = hits[j];
        if (nextHit.distance - hit.distance > COLLIDER_INTERACTABLE_PEEK_M) {
          break;
        }
        const behind = classify(nextHit);
        if (
          behind !== null &&
          (behind.kind === 'seat' ||
            behind.kind === 'hero' ||
            behind.kind === 'booth')
        ) {
          return behind;
        }
      }
    }

    return intent;
  }
  return NONE;
}

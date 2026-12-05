import * as THREE from 'three';
import { BLENDER_NODE_NAMES } from '@/lib/constants/exhibition';
import { findSeatAnchor } from '@/lib/three/sofa';

export const GAZE_FUSE_SECONDS = 1.5 as const;

export interface GazeState {
  targetId: string | null;
  elapsedSeconds: number;
  triggered: boolean;
}

export interface GazeStepResult {
  state: GazeState;
  progress: number;
  triggeredTargetId: string | null;
}

export interface ResolvedGazeHit {
  targetId: string;
  object: THREE.Object3D;
}

export interface MutableGazeHit {
  targetId: string | null;
  object: THREE.Object3D | null;
}

export function createInitialGazeState(): GazeState {
  return {
    targetId: null,
    elapsedSeconds: 0,
    triggered: false,
  };
}

/**
 * Zero-allocation in-place fuse timer step used inside useFrame.
 * Mutates `out` (and `out.state`) directly.
 */
export function advanceGazeInto(
  out: GazeStepResult,
  prev: GazeState,
  hitTargetId: string | null,
  deltaSeconds: number,
  fuseSeconds: number = GAZE_FUSE_SECONDS
): GazeStepResult {
  const safeFuse =
    Number.isFinite(fuseSeconds) && fuseSeconds > 0
      ? fuseSeconds
      : GAZE_FUSE_SECONDS;
  const dt =
    Number.isFinite(deltaSeconds) && deltaSeconds > 0 ? deltaSeconds : 0;

  if (!hitTargetId) {
    out.state.targetId = null;
    out.state.elapsedSeconds = 0;
    out.state.triggered = false;
    out.progress = 0;
    out.triggeredTargetId = null;
    return out;
  }

  // Switched to a different target (or started gazing from empty space)
  if (prev.targetId !== hitTargetId) {
    const nextElapsed = Math.min(safeFuse, dt);
    const didTrigger = nextElapsed >= safeFuse;
    out.state.targetId = hitTargetId;
    out.state.elapsedSeconds = nextElapsed;
    out.state.triggered = didTrigger;
    out.progress = Math.min(1, nextElapsed / safeFuse);
    out.triggeredTargetId = didTrigger ? hitTargetId : null;
    return out;
  }

  // Already triggered on this dwell -> never double-trigger until gaze leaves target
  if (prev.triggered) {
    out.state.targetId = hitTargetId;
    out.state.elapsedSeconds = safeFuse;
    out.state.triggered = true;
    out.progress = 1;
    out.triggeredTargetId = null;
    return out;
  }

  const prevElapsed =
    Number.isFinite(prev.elapsedSeconds) && prev.elapsedSeconds > 0
      ? prev.elapsedSeconds
      : 0;
  const nextElapsed = Math.min(safeFuse, prevElapsed + dt);
  const didTrigger = nextElapsed >= safeFuse;

  out.state.targetId = hitTargetId;
  out.state.elapsedSeconds = nextElapsed;
  out.state.triggered = didTrigger;
  out.progress = Math.min(1, nextElapsed / safeFuse);
  out.triggeredTargetId = didTrigger ? hitTargetId : null;
  return out;
}

/**
 * Pure immutable fuse timer step for unit tests and declarative callers.
 */
export function advanceGaze(
  prev: GazeState,
  hitTargetId: string | null,
  deltaSeconds: number,
  fuseSeconds: number = GAZE_FUSE_SECONDS
): GazeStepResult {
  const out: GazeStepResult = {
    state: createInitialGazeState(),
    progress: 0,
    triggeredTargetId: null,
  };
  return advanceGazeInto(out, prev, hitTargetId, deltaSeconds, fuseSeconds);
}

function isGazeIgnoredObject(obj: THREE.Object3D): boolean {
  let cursor: THREE.Object3D | null = obj;
  while (cursor) {
    if (
      cursor.name === 'Vr_Gaze_Reticle' ||
      cursor.name === 'Vr_Comfort_Fade' ||
      cursor.userData?.ignoreGaze === true
    ) {
      return true;
    }
    cursor = cursor.parent;
  }
  return false;
}

function findBoothIdUpward(obj: THREE.Object3D): string | null {
  let cursor: THREE.Object3D | null = obj;
  while (cursor) {
    const boothId = cursor.userData?.boothId;
    if (typeof boothId === 'string' && boothId.length > 0) {
      return boothId;
    }
    cursor = cursor.parent;
  }
  return null;
}

function classifySingleHitInto(
  obj: THREE.Object3D,
  out: MutableGazeHit
): boolean {
  // 1. Explicit userData.gazeTargetId or VrBtn_* takes highest priority (3D VR UI panels)
  let cursor: THREE.Object3D | null = obj;
  while (cursor) {
    const explicitId = cursor.userData?.gazeTargetId;
    if (typeof explicitId === 'string' && explicitId.length > 0) {
      out.targetId = explicitId;
      out.object = cursor;
      return true;
    }
    if (cursor.name.startsWith('VrBtn_')) {
      out.targetId = cursor.name;
      out.object = cursor;
      return true;
    }
    cursor = cursor.parent;
  }

  // 2. Seat_XX takes priority over child Collider_Wall (GreyboxArchitecture wraps Collider_Wall inside Seat_XX)
  const seatAnchor = findSeatAnchor(obj);
  if (seatAnchor) {
    out.targetId = seatAnchor.name;
    out.object = seatAnchor;
    return true;
  }

  // 3. Reject d = 2 Booth_Placeholder meshes as opaque non-interactable blockers
  //    so distant booths never prematurely download .glb assets or leak useGLTF cache.
  cursor = obj;
  while (cursor) {
    if (cursor.name === 'Booth_Placeholder') {
      out.targetId = null;
      out.object = null;
      return false;
    }
    cursor = cursor.parent;
  }

  // 4. Corridor Waypoint_XX, Slot_Poster_XX, Slot_Model_XX, and the tagged hero collider
  cursor = obj;
  while (cursor) {
    const name = cursor.name;
    if (cursor.userData?.interactable === 'hero') {
      out.targetId = name;
      out.object = cursor;
      return true;
    }
    if (name.startsWith(BLENDER_NODE_NAMES.waypointPrefix)) {
      out.targetId = name;
      out.object = cursor;
      return true;
    }
    if (name.startsWith('Slot_Poster_')) {
      const boothId = findBoothIdUpward(cursor);
      out.targetId = boothId ? `Slot_Poster:${boothId}` : name;
      out.object = cursor;
      return true;
    }
    if (name.startsWith('Slot_Model_')) {
      const boothId = findBoothIdUpward(cursor);
      out.targetId = boothId ? `Slot_Model:${boothId}` : name;
      out.object = cursor;
      return true;
    }
    cursor = cursor.parent;
  }

  out.targetId = null;
  out.object = null;
  return false;
}

/**
 * Zero-allocation resolver for useFrame raycast hits.
 * Picks the closest non-ignored intersection; if the closest visible surface is an
 * opaque non-interactable blocker (e.g. wall/pedestal), returns false so users cannot gaze through walls.
 */
export function findClosestGazeHit(
  intersections: ReadonlyArray<{ object: THREE.Object3D; distance: number }>,
  out: MutableGazeHit
): boolean {
  let closestHit: { object: THREE.Object3D; distance: number } | null = null;

  for (let i = 0; i < intersections.length; i++) {
    const hit = intersections[i];
    if (!hit || !hit.object || isGazeIgnoredObject(hit.object)) {
      continue;
    }
    if (closestHit === null || hit.distance < closestHit.distance) {
      closestHit = hit;
    }
  }

  if (!closestHit) {
    out.targetId = null;
    out.object = null;
    return false;
  }

  return classifySingleHitInto(closestHit.object, out);
}

export function resolveGazeTargetFromIntersections(
  intersections: ReadonlyArray<{ object: THREE.Object3D; distance: number }>
): ResolvedGazeHit | null {
  const result: MutableGazeHit = { targetId: null, object: null };
  if (findClosestGazeHit(intersections, result) && result.targetId && result.object) {
    return {
      targetId: result.targetId,
      object: result.object,
    };
  }
  return null;
}

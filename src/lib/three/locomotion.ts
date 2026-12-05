/**
 * Pure locomotion helpers (PRD FR-02). No three.js or React imports, so every
 * movement rule can be unit-tested without WebGL.
 */

export const WALK_SPEED_MPS = 2.8;
export const TAP_MAX_DURATION_MS = 200;
export const TAP_MAX_MOVE_PX = 8;
export const COLLISION_RADIUS_M = 0.35;
export const COLLISION_PROBE_HEIGHTS_M = [0.5, 1.2] as const;
export const ARRIVAL_EPSILON_M = 0.05;
export const STUCK_WINDOW_S = 0.75;
export const STUCK_MIN_PROGRESS_M = 0.05;

/** A tap is a press shorter than 200 ms that moved less than 8 px. */
export function isTapGesture(durationMs: number, dxPx: number, dyPx: number): boolean {
  return durationMs < TAP_MAX_DURATION_MS && Math.hypot(dxPx, dyPx) < TAP_MAX_MOVE_PX;
}

const TYPING_INPUT_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/** True when keystrokes belong to a text field, so WASD must not move the visitor. */
export function isTypingTarget(el: Element | null): boolean {
  if (!el) return false;
  if (TYPING_INPUT_TAGS.has(el.tagName)) return true;
  const attr = el.getAttribute('contenteditable');
  if (attr !== null) return attr.toLowerCase() !== 'false';
  const html = el as HTMLElement;
  return html.contentEditable === 'true' || html.isContentEditable === true;
}

/** Opposite keys cancel. W/ArrowUp forward, S/ArrowDown back, D/ArrowRight strafe right, A/ArrowLeft left. */
export function keyboardAxes(pressedCodes: ReadonlySet<string>): {
  forward: number;
  strafe: number;
} {
  const fwd =
    (pressedCodes.has('KeyW') || pressedCodes.has('ArrowUp') ? 1 : 0) -
    (pressedCodes.has('KeyS') || pressedCodes.has('ArrowDown') ? 1 : 0);
  const strafe =
    (pressedCodes.has('KeyD') || pressedCodes.has('ArrowRight') ? 1 : 0) -
    (pressedCodes.has('KeyA') || pressedCodes.has('ArrowLeft') ? 1 : 0);
  return { forward: fwd, strafe };
}

/**
 * World-space move direction for a yaw. Forward is (-sin yaw, -cos yaw) and
 * right is (cos yaw, -sin yaw). Diagonals are normalized to length 1.
 */
export function moveVectorFromAxes(
  forward: number,
  strafe: number,
  yaw: number
): { x: number; z: number } {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  let x = -sin * forward + cos * strafe;
  let z = -cos * forward - sin * strafe;
  const len = Math.hypot(x, z);
  if (len > 1) {
    x /= len;
    z /= len;
  }
  return { x, z };
}

/** Move at a constant speed toward (tx, tz) and snap onto it when within reach. */
export function stepToward(
  x: number,
  z: number,
  tx: number,
  tz: number,
  speed: number,
  dt: number
): { x: number; z: number; arrived: boolean } {
  const dx = tx - x;
  const dz = tz - z;
  const dist = Math.hypot(dx, dz);
  const step = speed * dt;
  if (dist <= Math.max(step, ARRIVAL_EPSILON_M)) {
    return { x: tx, z: tz, arrived: true };
  }
  const k = step / dist;
  return { x: x + dx * k, z: z + dz * k, arrived: false };
}

/** Returns true when a ray from (originX, originZ) along (dirX, dirZ) hits a wall within maxDistance. */
export type CollisionProbe = (
  originX: number,
  originZ: number,
  dirX: number,
  dirZ: number,
  maxDistance: number
) => boolean;

/**
 * Try the full move, then slide along x alone, then along z alone, then stay.
 * This lets a visitor glide along a wall instead of sticking to it.
 */
export function resolveCollisionMove(
  x: number,
  z: number,
  dx: number,
  dz: number,
  probe: CollisionProbe,
  radius: number = COLLISION_RADIUS_M
): { dx: number; dz: number } {
  const candidates: Array<[number, number]> = [
    [dx, dz],
    [dx, 0],
    [0, dz],
  ];
  for (const [cx, cz] of candidates) {
    const len = Math.hypot(cx, cz);
    if (len === 0) continue;
    const blocked = probe(x, z, cx / len, cz / len, len + radius);
    if (!blocked) return { dx: cx, dz: cz };
  }
  return { dx: 0, dz: 0 };
}

export interface StuckTracker {
  elapsed: number;
  anchorX: number;
  anchorZ: number;
}

export function createStuckTracker(x: number, z: number): StuckTracker {
  return { elapsed: 0, anchorX: x, anchorZ: z };
}

/**
 * Returns true when the visitor has made less than STUCK_MIN_PROGRESS_M of
 * progress in STUCK_WINDOW_S, which means auto-walk is blocked. Any real
 * progress re-anchors the tracker.
 */
export function updateStuckTracker(
  t: StuckTracker,
  x: number,
  z: number,
  dt: number
): boolean {
  const moved = Math.hypot(x - t.anchorX, z - t.anchorZ);
  if (moved >= STUCK_MIN_PROGRESS_M) {
    t.anchorX = x;
    t.anchorZ = z;
    t.elapsed = 0;
    return false;
  }
  t.elapsed += dt;
  return t.elapsed >= STUCK_WINDOW_S;
}

/**
 * Yaw in radians so a marker whose local forward (toes) is -Z points from
 * `(fromX, fromZ)` toward `(toX, toZ)` (matching camera forward `(-sin, -cos)`).
 */
export function computeFootprintYaw(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  fallbackYaw: number = 0
): number {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  if (Math.hypot(dx, dz) < 1e-3) {
    return Number.isFinite(fallbackYaw) ? fallbackYaw : 0;
  }
  return Math.atan2(-dx, -dz);
}

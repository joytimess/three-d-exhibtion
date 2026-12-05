import type * as THREE from 'three';

/** Timed camera move for sit/stand transitions (PRD FR-03, 0.35 s). */
export interface CameraTween {
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromYaw: number;
  toYaw: number | null;
  elapsed: number;
  duration: number;
}

export function smoothstep01(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

const TWO_PI = Math.PI * 2;

/** Signed angle from `from` to `to`, taking the shorter way around. */
function shortestAngleDelta(from: number, to: number): number {
  let d = (to - from) % TWO_PI;
  if (d > Math.PI) d -= TWO_PI;
  if (d <= -Math.PI) d += TWO_PI;
  return d;
}

/**
 * Write the tween position at `tw.elapsed` into `outPos` (no allocation) and
 * return the yaw to apply (null when the tween keeps yaw) and whether it has
 * finished. On completion the exact target is written.
 */
export function sampleCameraTween(
  tw: CameraTween,
  outPos: THREE.Vector3
): { yaw: number | null; done: boolean } {
  const t = tw.duration > 0 ? Math.min(1, tw.elapsed / tw.duration) : 1;
  const done = t >= 1;

  if (done) {
    outPos.copy(tw.toPos);
    return { yaw: tw.toYaw, done: true };
  }

  const k = smoothstep01(t);
  outPos.lerpVectors(tw.fromPos, tw.toPos, k);
  const yaw =
    tw.toYaw === null
      ? null
      : tw.fromYaw + shortestAngleDelta(tw.fromYaw, tw.toYaw) * k;
  return { yaw, done: false };
}

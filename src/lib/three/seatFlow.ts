import {
  STANDING_EYE_HEIGHT,
  SITTING_EYE_HEIGHT,
} from '@/lib/constants/exhibition';
import { clampWalkBounds, type WalkBounds } from '@/lib/three/layoutC';
import type { SeatNodeId } from '@/lib/three/layoutCContract';
import type { SeatAnchorC } from '@/lib/three/layoutCRegistry';
import { STAND_STEP_OUT_DISTANCE } from '@/lib/three/sofa';

export const SEAT_APPROACH_OFFSET_M = 0.55;
export const SEAT_TRIGGER_DISTANCE_M = 0.6;
export const SIT_TRANSITION_S = 0.35;

/**
 * Index decision #5. Lounge_01..03 (yaw -90°) already face the table with the
 * "-Z local = front" convention; Lounge_04 (yaw 0°) needs a half turn. Courtyard
 * seats are left at 0 until they are verified visually in a browser.
 */
export const SEAT_FACING_CORRECTION_RAD: Readonly<
  Partial<Record<SeatNodeId, number>>
> = { Seat_Lounge_04: Math.PI };

function wrapToPi(angle: number): number {
  let a = angle % (2 * Math.PI);
  if (a <= -Math.PI) a += 2 * Math.PI;
  if (a > Math.PI) a -= 2 * Math.PI;
  return a;
}

/** Camera yaw while seated. Forward for yaw is (-sin yaw, -cos yaw). */
export function resolveSeatFacingYaw(seat: SeatAnchorC): number {
  return wrapToPi(seat.nodeYaw + (SEAT_FACING_CORRECTION_RAD[seat.id] ?? 0));
}

/** Point in front of the seat, where the visitor stops before sitting. */
export function computeSeatApproachPoint(seat: SeatAnchorC): { x: number; z: number } {
  const yaw = resolveSeatFacingYaw(seat);
  return {
    x: seat.position[0] - Math.sin(yaw) * SEAT_APPROACH_OFFSET_M,
    z: seat.position[2] - Math.cos(yaw) * SEAT_APPROACH_OFFSET_M,
  };
}

/** Seated camera: absolute 1.18 m, which lines up with the seated avatar's gaze. */
export function computeSitCameraPose(seat: SeatAnchorC): {
  position: [number, number, number];
  yaw: number;
} {
  return {
    position: [seat.position[0], SITTING_EYE_HEIGHT, seat.position[2]],
    yaw: resolveSeatFacingYaw(seat),
  };
}

/** Standing pose one step in front of the seat, clamped to the walk bounds. */
export function computeSeatStandPose(
  seat: SeatAnchorC,
  walkBounds: WalkBounds | null
): { position: [number, number, number]; yaw: number } {
  const yaw = resolveSeatFacingYaw(seat);
  const rawX = seat.position[0] - Math.sin(yaw) * STAND_STEP_OUT_DISTANCE;
  const rawZ = seat.position[2] - Math.cos(yaw) * STAND_STEP_OUT_DISTANCE;
  const clamped = walkBounds
    ? clampWalkBounds(rawX, rawZ, walkBounds)
    : { x: rawX, z: rawZ };
  return {
    position: [clamped.x, STANDING_EYE_HEIGHT, clamped.z],
    yaw,
  };
}

export function horizontalDistance(
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  return Math.hypot(ax - bx, az - bz);
}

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
const COURTYARD_STAND_STEP_OUT_M = 0.85;
const LOUNGE_STAND_STEP_OUT_M = 0.9;
/**
 * OBJ_KaryaSelatan_Bench is rotated -35 deg inside an axis-aligned Collider_Wall
 * box (x in [17.7, 19.5], z in [-18.3, -16.9]). Stepping out 1.55 m places both
 * Seat_Bench_01 and Seat_Bench_02 cleanly outside the AABB with >= 0.47 m clearance.
 */
const BENCH_STAND_STEP_OUT_M = 1.55;

/**
 * Index decision #5. Lounge_01..03 (yaw -90°) already face the table with the
 * "-Z local = front" convention; Lounge_04 (yaw 0°) needs a half turn.
 * OBJ_KaryaSelatan_Bench local +Z faces inward into the room, so Seat_Bench_01..02
 * also receive a half turn. Courtyard seats face radially outward natively.
 */
export const SEAT_FACING_CORRECTION_RAD: Readonly<
  Partial<Record<SeatNodeId, number>>
> = {
  Seat_Lounge_04: Math.PI,
  Seat_Bench_01: Math.PI,
  Seat_Bench_02: Math.PI,
};

/**
 * Forward sitting offset (metres along the seat's facing heading) for deep
 * Lounge sofa cushions so seated avatar knees and shins clear the front cushion
 * lip (~0.43-0.45 m from raw GLB empty) instead of clipping inside the sofa.
 */
export const SEAT_SITTING_FORWARD_OFFSET_M: Readonly<
  Partial<Record<SeatNodeId, number>>
> = {
  Seat_Lounge_01: 0.22,
  Seat_Lounge_02: 0.22,
  Seat_Lounge_03: 0.22,
  Seat_Lounge_04: 0.24,
};

export interface SeatPickVolumeSpec {
  position: [number, number, number];
  rotationY: number;
  size: [number, number, number];
}

/**
 * Full-coverage pick box per seat, aligned with the seat's facing heading and
 * sized to protrude slightly past the surrounding furniture collider so clicking
 * anywhere on the Lounge sofa, Courtyard circular bench, or Bulat 1 bench works.
 */
export function computeSeatPickVolume(seat: SeatAnchorC): SeatPickVolumeSpec {
  const yaw = resolveSeatFacingYaw(seat);
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);

  if (seat.id.startsWith('Seat_Courtyard_')) {
    return {
      position: [
        seat.position[0] + fwdX * 0.16,
        0.48,
        seat.position[2] + fwdZ * 0.16,
      ],
      rotationY: yaw,
      size: [2.45, 0.96, 0.95],
    };
  }

  if (seat.id === 'Seat_Lounge_04') {
    // Covers the south leg and corner of the L-shaped sofa.
    return {
      position: [
        seat.position[0] + fwdX * 0.12 - rightX * 0.35,
        0.52,
        seat.position[2] + fwdZ * 0.12 - rightZ * 0.35,
      ],
      rotationY: yaw,
      size: [2.75, 1.05, 1.55],
    };
  }

  if (seat.id.startsWith('Seat_Lounge_')) {
    return {
      position: [
        seat.position[0] + fwdX * 0.12,
        0.52,
        seat.position[2] + fwdZ * 0.12,
      ],
      rotationY: yaw,
      size: [1.55, 1.05, 1.48],
    };
  }

  // Wooden bench in Ruang Karya Selatan / Bulat 1 (`Seat_Bench_01..02`).
  return {
    position: [
      seat.position[0] + fwdX * 0.1,
      0.48,
      seat.position[2] + fwdZ * 0.1,
    ],
    rotationY: yaw,
    size: [0.95, 0.96, 0.8],
  };
}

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

/** Seated anchor on the furniture surface, shifted forward where deep cushions require it. */
export function computeSeatedPosition(
  seat: SeatAnchorC
): [number, number, number] {
  const offset = SEAT_SITTING_FORWARD_OFFSET_M[seat.id] ?? 0;
  if (offset === 0) {
    return [seat.position[0], seat.position[1], seat.position[2]];
  }
  const yaw = resolveSeatFacingYaw(seat);
  return [
    seat.position[0] - Math.sin(yaw) * offset,
    seat.position[1],
    seat.position[2] - Math.cos(yaw) * offset,
  ];
}

/** Seated camera: absolute 1.18 m, which lines up with the seated avatar's gaze. */
export function computeSitCameraPose(seat: SeatAnchorC): {
  position: [number, number, number];
  yaw: number;
} {
  const seated = computeSeatedPosition(seat);
  return {
    position: [seated[0], SITTING_EYE_HEIGHT, seated[2]],
    yaw: resolveSeatFacingYaw(seat),
  };
}

/** Standing pose cleanly in front of the seat collider, clamped to the walk bounds. */
export function computeSeatStandPose(
  seat: SeatAnchorC,
  walkBounds: WalkBounds | null
): { position: [number, number, number]; yaw: number } {
  const yaw = resolveSeatFacingYaw(seat);
  const stepOut = seat.id.startsWith('Seat_Courtyard_')
    ? COURTYARD_STAND_STEP_OUT_M
    : seat.id.startsWith('Seat_Bench_')
      ? BENCH_STAND_STEP_OUT_M
      : seat.id.startsWith('Seat_Lounge_')
        ? LOUNGE_STAND_STEP_OUT_M
        : STAND_STEP_OUT_DISTANCE;
  const rawX = seat.position[0] - Math.sin(yaw) * stepOut;
  const rawZ = seat.position[2] - Math.cos(yaw) * stepOut;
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

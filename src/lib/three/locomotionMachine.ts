import type { SeatNodeId } from '@/lib/three/layoutCContract';

export type LocomotionMode =
  | 'FREE'
  | 'AUTO_WALK'
  | 'SEAT_APPROACH'
  | 'SEAT_PENDING'
  | 'SITTING';

export interface LocomotionState {
  mode: LocomotionMode;
  target: { x: number; z: number } | null;
  targetYaw?: number | null;
  seatId: SeatNodeId | null;
}

export type LocomotionEvent =
  | { type: 'FLOOR_TAP'; x: number; z: number; yaw?: number }
  | { type: 'SEAT_APPROACH'; seatId: SeatNodeId; x: number; z: number; yaw?: number }
  | { type: 'MANUAL_INPUT' }
  | { type: 'ARRIVED' }
  | { type: 'BLOCKED' }
  | { type: 'SEAT_GRANTED'; seatId: SeatNodeId }
  | { type: 'SEAT_DENIED' }
  | { type: 'STAND_UP' }
  | { type: 'RESET' };

export const INITIAL_LOCOMOTION: LocomotionState = {
  mode: 'FREE',
  target: null,
  targetYaw: null,
  seatId: null,
};

const FREE_LIKE: ReadonlySet<LocomotionMode> = new Set<LocomotionMode>([
  'FREE',
  'AUTO_WALK',
  'SEAT_APPROACH',
]);

const FREE_STATE: LocomotionState = INITIAL_LOCOMOTION;

/**
 * Pure transition table. Events with no row for the current mode return the
 * same state object, so callers can detect "no change" by identity.
 */
export function reduceLocomotion(
  s: LocomotionState,
  e: LocomotionEvent
): LocomotionState {
  switch (e.type) {
    case 'RESET':
      return INITIAL_LOCOMOTION;

    case 'FLOOR_TAP':
      if (FREE_LIKE.has(s.mode)) {
        return {
          mode: 'AUTO_WALK',
          target: { x: e.x, z: e.z },
          targetYaw: typeof e.yaw === 'number' && Number.isFinite(e.yaw) ? e.yaw : null,
          seatId: null,
        };
      }
      // Tapping the floor while seated stands the visitor up (decision #7).
      if (s.mode === 'SITTING') return FREE_STATE;
      return s;

    case 'SEAT_APPROACH':
      if (FREE_LIKE.has(s.mode)) {
        return {
          mode: 'SEAT_APPROACH',
          target: { x: e.x, z: e.z },
          targetYaw: typeof e.yaw === 'number' && Number.isFinite(e.yaw) ? e.yaw : null,
          seatId: e.seatId,
        };
      }
      return s;

    case 'MANUAL_INPUT':
      if (
        s.mode === 'AUTO_WALK' ||
        s.mode === 'SEAT_APPROACH' ||
        s.mode === 'SEAT_PENDING' ||
        s.mode === 'SITTING'
      ) {
        return FREE_STATE;
      }
      return s;

    case 'ARRIVED':
      if (s.mode === 'AUTO_WALK') return FREE_STATE;
      if (s.mode === 'SEAT_APPROACH') {
        return { mode: 'SEAT_PENDING', target: null, targetYaw: null, seatId: s.seatId };
      }
      return s;

    case 'BLOCKED':
      if (s.mode === 'AUTO_WALK' || s.mode === 'SEAT_APPROACH') return FREE_STATE;
      return s;

    case 'SEAT_GRANTED':
      if (s.mode === 'SEAT_PENDING' && s.seatId === e.seatId) {
        return { mode: 'SITTING', target: null, targetYaw: null, seatId: e.seatId };
      }
      return s;

    case 'SEAT_DENIED':
      if (s.mode === 'SEAT_PENDING') return FREE_STATE;
      return s;

    case 'STAND_UP':
      if (s.mode === 'SITTING') return FREE_STATE;
      return s;
  }
}

export function isMarkerVisible(s: LocomotionState): boolean {
  return s.mode === 'AUTO_WALK' || s.mode === 'SEAT_APPROACH';
}

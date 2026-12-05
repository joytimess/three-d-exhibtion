import type {
  AvatarState,
  PlayerPosePayload,
} from '@/lib/multiplayer/protocol';
import { isSeatNodeId } from '@/lib/three/layoutCContract';
import type { SeatAnchorMap } from '@/lib/three/layoutCRegistry';
import {
  SEAT_SITTING_FORWARD_OFFSET_M,
  resolveSeatFacingYaw,
} from '@/lib/three/seatFlow';
import { clampFrameDelta } from '@/lib/three/rpm';

export interface AvatarTransform {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export type AvatarClipName = 'Idle' | 'Walk' | 'Sitting';

export const AVATAR_LERP_SPEED = 10 as const;
export const AVATAR_CROSSFADE_S = 0.25 as const;

const TWO_PI = Math.PI * 2;

function shortestAngleDelta(currentYaw: number, targetYaw: number): number {
  const raw = (targetYaw - currentYaw + Math.PI) % TWO_PI;
  const wrapped = raw < 0 ? raw + TWO_PI : raw;
  return wrapped - Math.PI;
}

export function stepAvatarTransformInPlace(
  current: AvatarTransform,
  target: AvatarTransform,
  deltaSeconds: number
): void {
  const dt = clampFrameDelta(deltaSeconds);
  const alpha = 1 - Math.exp(-AVATAR_LERP_SPEED * dt);

  current.x += (target.x - current.x) * alpha;
  current.y += (target.y - current.y) * alpha;
  current.z += (target.z - current.z) * alpha;
  current.yaw += shortestAngleDelta(current.yaw, target.yaw) * alpha;
}

export function stepAvatarTransform(
  current: AvatarTransform,
  target: AvatarTransform,
  deltaSeconds: number
): AvatarTransform {
  const next: AvatarTransform = {
    x: current.x,
    y: current.y,
    z: current.z,
    yaw: current.yaw,
  };
  stepAvatarTransformInPlace(next, target, deltaSeconds);
  return next;
}

export function clipForState(state: AvatarState): AvatarClipName {
  if (state === 'walking') return 'Walk';
  if (state === 'sitting') return 'Sitting';
  return 'Idle';
}

/**
 * Where a remote avatar stands or sits, in camera-convention yaw (RiggedAvatar
 * adds PI for the model's +Z facing). A seated avatar snaps to its seat node,
 * on the floor, facing the seat. Anything else, or an unknown seat, uses the
 * broadcast pose with y = 0.
 */
export function resolveRemoteAvatarTarget(
  pose: Pick<PlayerPosePayload, 'x' | 'z' | 'yaw' | 'state' | 'seatId'>,
  seats: Readonly<SeatAnchorMap> | null,
  out: AvatarTransform
): AvatarTransform {
  const seatId = pose.seatId;
  const seat =
    pose.state === 'sitting' && seats && seatId && isSeatNodeId(seatId)
      ? seats[seatId]
      : undefined;

  if (seat) {
    const yaw = resolveSeatFacingYaw(seat);
    const forwardOffset = SEAT_SITTING_FORWARD_OFFSET_M[seat.id] ?? 0;
    out.x = seat.position[0] - Math.sin(yaw) * forwardOffset;
    out.y = 0;
    out.z = seat.position[2] - Math.cos(yaw) * forwardOffset;
    out.yaw = yaw;
    return out;
  }

  out.x = pose.x;
  out.y = 0;
  out.z = pose.z;
  out.yaw = pose.yaw;
  return out;
}

export function avatarRootY(_state: AvatarState): number {
  void _state;
  return 0;
}

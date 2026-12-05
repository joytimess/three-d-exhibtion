import type { AvatarState } from '@/lib/multiplayer/protocol';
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

export function avatarRootY(_state: AvatarState): number {
  void _state;
  return 0;
}

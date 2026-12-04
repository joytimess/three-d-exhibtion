export const MAX_FRAME_DELTA = 0.1;

export function clampFrameDelta(deltaSeconds: number): number {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
    return 0;
  }
  return Math.min(deltaSeconds, MAX_FRAME_DELTA);
}

export function rpmToRadPerSec(rpm: number): number {
  if (!Number.isFinite(rpm) || rpm <= 0) {
    return 0;
  }
  return (2 * Math.PI * rpm) / 60;
}

export function computeRotationStep(
  rpm: number,
  deltaSeconds: number,
  isPlaying: boolean
): number {
  if (!isPlaying) {
    return 0;
  }
  const dt = clampFrameDelta(deltaSeconds);
  const omega = rpmToRadPerSec(rpm);
  return omega * dt;
}

export function computeClipTimeScale(
  rpm: number,
  defaultRpm: number,
  isPlaying: boolean
): number {
  if (!isPlaying || !Number.isFinite(rpm) || rpm <= 0) {
    return 0;
  }
  if (!Number.isFinite(defaultRpm) || defaultRpm <= 0) {
    return 1;
  }
  return rpm / defaultRpm;
}

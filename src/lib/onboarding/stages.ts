export type OnboardingStage = 0 | 1 | 2 | 3;
export type OnboardingMode = 'non-vr' | 'vr';

export const STAGE_BOUNDS = [0, 0.24, 0.5, 0.76, 1] as const;
export const MODE_LOCK_PROGRESS = 0.76;
export const CAMERA_START_Z = 6;
export const CAMERA_END_Z = -14;
const STAGE_FADE = 0.04;
const LOCK_EPSILON = 0.001;

function sanitize(progress: number): number {
  return Number.isFinite(progress) ? progress : 0;
}

export function getStage(progress: number): OnboardingStage {
  const p = sanitize(progress);
  if (p >= STAGE_BOUNDS[3]) return 3;
  if (p >= STAGE_BOUNDS[2]) return 2;
  if (p >= STAGE_BOUNDS[1]) return 1;
  return 0;
}

export function clampProgress(
  progress: number,
  selectedMode: OnboardingMode | null
): number {
  const max = selectedMode === null ? MODE_LOCK_PROGRESS - LOCK_EPSILON : 1;
  return Math.min(max, Math.max(0, sanitize(progress)));
}

export function curtainOpenAmount(progress: number): number {
  const t = Math.min(1, Math.max(0, sanitize(progress) / STAGE_BOUNDS[1]));
  return t * t * (3 - 2 * t);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function cameraZForProgress(progress: number): number {
  const t = Math.min(1, Math.max(0, sanitize(progress)));
  return CAMERA_START_Z + (CAMERA_END_Z - CAMERA_START_Z) * easeInOutCubic(t);
}

export function stageCardOpacity(
  stage: OnboardingStage,
  progress: number
): number {
  const p = sanitize(progress);
  const lo = STAGE_BOUNDS[stage];
  const hi = STAGE_BOUNDS[stage + 1];
  if (p < lo || p > hi) return 0;
  const fadeIn = stage === 0 ? 1 : Math.min(1, (p - lo) / STAGE_FADE);
  const fadeOut = stage === 3 ? 1 : Math.min(1, (hi - p) / STAGE_FADE);
  return Math.max(0, Math.min(fadeIn, fadeOut));
}

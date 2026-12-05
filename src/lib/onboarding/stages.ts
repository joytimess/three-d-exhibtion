export type OnboardingStage = 0 | 1 | 2 | 3;
export type OnboardingMode = 'non-vr' | 'vr';

export const STAGE_BOUNDS = [0, 0.24, 0.5, 0.76, 1] as const;
export const MODE_LOCK_PROGRESS = 0.76;
/** Scroll ratios the rail / CTA buttons jump to; each sits inside its stage band. */
export const STAGE_SCROLL_TARGETS = [0, 0.37, 0.63, 0.95] as const;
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

export const ZOOM_SCALE_MIN = 0.84;
export const ZOOM_SCALE_MAX = 1.24;

interface ZoomWindow {
  fadeInStart: number;
  peakStart: number;
  peakEnd: number;
  fadeOutEnd: number;
}

/**
 * Per-stage zoom windows. Layers fade in while scaling up from 0.84 (the
 * camera dollies toward them) and fade out while scaling to 1.24 (zooming
 * past the viewer). Stage 02 holds until the mode lock edge and stage 03 never
 * leaves, so a locked visitor never sees stage 03 leak in.
 */
const ZOOM_WINDOWS: Record<OnboardingStage, ZoomWindow> = {
  0: { fadeInStart: -1, peakStart: 0, peakEnd: 0.02, fadeOutEnd: 0.12 },
  1: { fadeInStart: 0.2, peakStart: 0.3, peakEnd: 0.42, fadeOutEnd: 0.52 },
  2: { fadeInStart: 0.42, peakStart: 0.52, peakEnd: MODE_LOCK_PROGRESS, fadeOutEnd: 0.86 },
  3: { fadeInStart: MODE_LOCK_PROGRESS, peakStart: 0.86, peakEnd: 2, fadeOutEnd: 3 },
};

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function zoomLayerStyle(
  stage: OnboardingStage,
  progress: number
): { opacity: number; scale: number } {
  const p = sanitize(progress);
  const w = ZOOM_WINDOWS[stage];
  if (p < w.fadeInStart) return { opacity: 0, scale: ZOOM_SCALE_MIN };
  if (p < w.peakStart) {
    const t = smoothstep(w.fadeInStart, w.peakStart, p);
    return { opacity: t, scale: ZOOM_SCALE_MIN + t * (1 - ZOOM_SCALE_MIN) };
  }
  if (p <= w.peakEnd) return { opacity: 1, scale: 1 };
  if (p < w.fadeOutEnd) {
    const t = smoothstep(w.peakEnd, w.fadeOutEnd, p);
    return { opacity: 1 - t, scale: 1 + t * (ZOOM_SCALE_MAX - 1) };
  }
  return { opacity: 0, scale: ZOOM_SCALE_MAX };
}

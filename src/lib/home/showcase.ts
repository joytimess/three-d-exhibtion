import type { BoothWithCategory, InteractionType, SpinAxis } from '@/types/database';

export interface ShowcaseWork {
  id: string;
  title: string;
  modelUrl: string;
  categorySlug: string | null;
  categoryName: string | null;
  interactionType: InteractionType;
  spinAxis: SpinAxis | null;
  defaultRpm: number;
}

/** Swipes shorter than this (px) are taps, not a request for the next work. */
export const SWIPE_THRESHOLD_PX = 40;

/** Slim, serializable view of a published booth for the home page carousel. */
export function toShowcaseWork(booth: BoothWithCategory): ShowcaseWork | null {
  if (!booth.model_url) return null;
  return {
    id: booth.id,
    title: booth.title ?? 'Karya',
    modelUrl: booth.model_url,
    categorySlug: booth.category?.slug ?? null,
    categoryName: booth.category?.name ?? null,
    interactionType: booth.interaction_type ?? 'static',
    spinAxis: booth.spin_axis ?? null,
    defaultRpm: booth.default_rpm ?? 0,
  };
}

/** Fisher–Yates; `random` is injectable so tests stay deterministic. */
export function shuffleWorks<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function filterWorksByCategory(
  works: readonly ShowcaseWork[],
  categorySlug: string | null
): ShowcaseWork[] {
  return categorySlug === null
    ? works.slice()
    : works.filter((w) => w.categorySlug === categorySlug);
}

/** Wraps around both ends so the carousel never dead-ends. */
export function stepIndex(current: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  return (((current + delta) % length) + length) % length;
}

/** Swipe left (negative dx) goes to the next work; swipe right to the previous. */
export function swipeDelta(dx: number): -1 | 0 | 1 {
  if (dx <= -SWIPE_THRESHOLD_PX) return 1;
  if (dx >= SWIPE_THRESHOLD_PX) return -1;
  return 0;
}

/** Rotation speed used for the showcase; keeps fast devices readable, never still. */
export function showcaseRpm(work: Pick<ShowcaseWork, 'interactionType' | 'defaultRpm'>): number {
  if (work.interactionType !== 'axis_spin') return 8;
  return Math.min(30, Math.max(6, work.defaultRpm || 12));
}

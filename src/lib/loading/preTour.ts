import {
  AVATAR_MODEL_URLS,
  MUSEUM_LAYOUT_URL,
} from '@/lib/constants/exhibition';
import {
  BOOTH_ACTIVE_RADIUS_M,
  distanceXZ,
  type SlotAnchor,
} from '@/lib/three/layoutC';
import type { BoothWithCategory } from '@/types/database';

export type PreTourStage = 'metadata' | 'building' | 'avatars' | 'works';

export const PRE_TOUR_STAGE_ORDER: readonly PreTourStage[] = [
  'metadata',
  'building',
  'avatars',
  'works',
] as const;

export const PRE_TOUR_STAGE_WEIGHTS: Readonly<Record<PreTourStage, number>> = {
  metadata: 0.1,
  building: 0.4,
  avatars: 0.2,
  works: 0.3,
} as const;

export const PRE_TOUR_STAGE_LABELS: Readonly<Record<PreTourStage, string>> = {
  metadata: 'Menyiapkan data karya & kategori',
  building: 'Memuat bangunan museum',
  avatars: 'Memuat karakter pengunjung',
  works: 'Memuat karya di area awal',
} as const;

export const PRE_TOUR_MIN_VISIBLE_MS = 300 as const;
export const PRE_TOUR_TIMEOUT_MS = 45_000 as const;

export interface PreTourItem {
  id: string;
  stage: PreTourStage;
  url: string | null;
  fatal: boolean;
}

export function buildWorkPreTourItems(
  booths: readonly BoothWithCategory[],
  slots: readonly SlotAnchor[],
  spawn: readonly [number, number, number]
): PreTourItem[] {
  const slotMap = new Map<number, SlotAnchor>();
  for (const s of slots) {
    slotMap.set(s.slotIndex, s);
  }

  const workItems: PreTourItem[] = [];
  for (const booth of booths) {
    if (booth.status !== 'published') continue;
    const anchor = slotMap.get(booth.slot_index);
    if (!anchor) continue;
    if (distanceXZ(anchor.position, spawn) <= BOOTH_ACTIVE_RADIUS_M) {
      workItems.push(
        {
          id: `model:${booth.id}`,
          stage: 'works',
          url: booth.model_url,
          fatal: false,
        },
        {
          id: `poster:${booth.id}`,
          stage: 'works',
          url: booth.poster_url,
          fatal: false,
        }
      );
    }
  }
  return workItems;
}

export function buildPreTourManifest(
  booths: readonly BoothWithCategory[],
  slots: readonly SlotAnchor[],
  spawn: readonly [number, number, number]
): PreTourItem[] {
  const baseItems: PreTourItem[] = [
    { id: 'metadata', stage: 'metadata', url: null, fatal: true },
    { id: 'building', stage: 'building', url: MUSEUM_LAYOUT_URL, fatal: true },
    ...(Object.entries(AVATAR_MODEL_URLS) as Array<[string, string]>).map(
      ([avatarId, url]): PreTourItem => ({
        id: `avatar:${avatarId}`,
        stage: 'avatars',
        url,
        fatal: true,
      })
    ),
  ];

  return [...baseItems, ...buildWorkPreTourItems(booths, slots, spawn)];
}

export function computePreTourProgress(
  items: readonly PreTourItem[],
  done: ReadonlySet<string>
): { percent: number; stage: PreTourStage } {
  if (items.length === 0) {
    return { percent: 100, stage: 'works' };
  }

  const allItemsDone = items.every((item) => done.has(item.id));
  if (allItemsDone) {
    return { percent: 100, stage: 'works' };
  }

  let weightedSum = 0;
  let activeStage: PreTourStage = 'works';
  let foundIncomplete = false;

  for (const stage of PRE_TOUR_STAGE_ORDER) {
    const stageItems = items.filter((item) => item.stage === stage);
    if (stageItems.length === 0) {
      continue;
    }
    const doneCount = stageItems.filter((item) => done.has(item.id)).length;
    if (!foundIncomplete && doneCount < stageItems.length) {
      activeStage = stage;
      foundIncomplete = true;
    }
    weightedSum += PRE_TOUR_STAGE_WEIGHTS[stage] * (doneCount / stageItems.length);
  }

  const percent = Math.min(99, Math.max(0, Math.round(weightedSum * 100)));
  return { percent, stage: activeStage };
}

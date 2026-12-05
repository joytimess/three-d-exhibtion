import { STANDING_EYE_HEIGHT } from '@/lib/constants/exhibition';
import { calculateBoothTransform } from '@/lib/three/layout';
import {
  computeFrontOfSlotPose,
  type SlotAnchor,
} from '@/lib/three/layoutC';
import type { BoothWithCategory } from '@/types/database';

export interface FrontOfBoothPose {
  position: [number, number, number];
  yaw: number;
}

export interface DeepLinkSpawnPose extends FrontOfBoothPose {
  booth: BoothWithCategory;
}

const CORRIDOR_VIEW_OFFSET_X = 1.5;

export function filterBooths(
  booths: BoothWithCategory[],
  query: string,
  categoryId: 'all' | string
): BoothWithCategory[] {
  const normalizedQuery = query.trim().toLowerCase();
  const normalizedCategory = categoryId.trim().toLowerCase();
  const filterByCategory =
    normalizedCategory.length > 0 &&
    normalizedCategory !== 'all' &&
    normalizedCategory !== 'semua';

  return booths.filter((booth) => {
    if (filterByCategory) {
      const matchesId = booth.category_id.toLowerCase() === normalizedCategory;
      const matchesSlug =
        (booth.category?.slug ?? '').toLowerCase() === normalizedCategory;
      const matchesName =
        (booth.category?.name ?? '').toLowerCase() === normalizedCategory;
      if (!matchesId && !matchesSlug && !matchesName) {
        return false;
      }
    }

    if (normalizedQuery.length === 0) {
      return true;
    }

    const haystack = `${booth.title} ${booth.description} ${booth.category?.name ?? ''}`.toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}

export function computeFrontOfBoothPose(slotIndex: number): FrontOfBoothPose {
  const transform = calculateBoothTransform(slotIndex);
  return {
    position: [
      transform.side * CORRIDOR_VIEW_OFFSET_X,
      STANDING_EYE_HEIGHT,
      transform.z,
    ],
    yaw: -transform.side * (Math.PI / 2),
  };
}

export function resolveDeepLinkSpawnPose(
  boothIdParam: string | null | undefined,
  publishedBooths: BoothWithCategory[],
  slots?: readonly SlotAnchor[]
): DeepLinkSpawnPose | null {
  if (typeof boothIdParam !== 'string') {
    return null;
  }
  const trimmed = boothIdParam.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const matched = publishedBooths.find(
    (b) =>
      b.id === trimmed &&
      b.status === 'published' &&
      typeof b.slot_index === 'number' &&
      Number.isInteger(b.slot_index) &&
      b.slot_index >= 0
  );

  if (!matched) {
    return null;
  }

  if (slots) {
    const anchor = slots.find((s) => s.slotIndex === matched.slot_index);
    if (!anchor) {
      return null;
    }
    const pose = computeFrontOfSlotPose(anchor);
    return {
      booth: matched,
      position: pose.position,
      yaw: pose.yaw,
    };
  }

  const pose = computeFrontOfBoothPose(matched.slot_index);
  return {
    booth: matched,
    position: pose.position,
    yaw: pose.yaw,
  };
}

export function buildBoothShareUrl(origin: string, boothId: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/exhibition?booth=${encodeURIComponent(boothId)}`;
}

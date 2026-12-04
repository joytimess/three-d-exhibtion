import { STANDING_EYE_HEIGHT } from '@/lib/constants/exhibition';
import { calculateBoothTransform } from '@/lib/three/layout';
import type { Booth } from '@/types/database';

export interface FrontOfBoothPose {
  position: [number, number, number];
  yaw: number;
}

export interface DeepLinkSpawnPose extends FrontOfBoothPose {
  booth: Booth;
}

const CORRIDOR_VIEW_OFFSET_X = 1.5;

export function filterBooths(
  booths: Booth[],
  query: string,
  category: string
): Booth[] {
  const normalizedQuery = query.trim().toLowerCase();
  const normalizedCategory = category.trim().toLowerCase();
  const filterByCategory =
    normalizedCategory.length > 0 &&
    normalizedCategory !== 'all' &&
    normalizedCategory !== 'semua';

  return booths.filter((booth) => {
    if (filterByCategory) {
      const boothCat = (booth.category ?? '').trim().toLowerCase();
      if (boothCat !== normalizedCategory) {
        return false;
      }
    }

    if (normalizedQuery.length === 0) {
      return true;
    }

    const haystack = `${booth.title} ${booth.description ?? ''} ${booth.category ?? ''}`.toLowerCase();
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
    // Facing the booth from the corridor: left wall (-X) => +PI/2, right wall (+X) => -PI/2
    yaw: -transform.side * (Math.PI / 2),
  };
}

export function resolveDeepLinkSpawnPose(
  boothIdParam: string | null | undefined,
  approvedBooths: Booth[]
): DeepLinkSpawnPose | null {
  if (typeof boothIdParam !== 'string') {
    return null;
  }
  const trimmed = boothIdParam.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const matched = approvedBooths.find(
    (b) =>
      b.id === trimmed &&
      b.status === 'approved' &&
      typeof b.slot_index === 'number' &&
      Number.isInteger(b.slot_index) &&
      b.slot_index >= 0
  );

  if (!matched || matched.slot_index === null) {
    return null;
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

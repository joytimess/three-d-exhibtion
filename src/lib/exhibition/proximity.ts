import type { SlotAnchor } from '@/lib/three/layoutC';
import type { CameraPose } from '@/stores/exhibitionStore';
import type { BoothWithCategory } from '@/types/database';

/** Default world coordinate of Joseph Plateau's bust pedestal in Hall Utama. */
export const HERO_WORLD_POSITION: readonly [number, number, number] = [
  0, 1.1, 14.5,
];

/** Max horizontal distance (m) from a booth pedestal to show front-of-booth actions. */
export const BOOTH_PROXIMITY_DISTANCE_M = 2.5;
/** Min cosine alignment between camera forward and vector to booth (~60° half-cone). */
export const BOOTH_FACING_MIN_DOT = 0.5;

/** Max horizontal distance (m) from Hero statue center (pedestal radius is 1.8 m). */
export const HERO_PROXIMITY_DISTANCE_M = 4.0;
/** Min cosine alignment when facing Joseph Plateau's bust. */
export const HERO_FACING_MIN_DOT = 0.5;

/** Shown when a visitor taps a booth or statue that is still out of reach. */
export const TOO_FAR_NOTICE = 'Dekati karya terlebih dahulu untuk melihat detailnya.';

export type ProximityTarget =
  | {
      kind: 'booth';
      booth: BoothWithCategory;
      slotIndex: number;
      distanceM: number;
    }
  | {
      kind: 'hero';
      distanceM: number;
    }
  | null;

/**
 * Finds the single artwork booth or the Joseph Plateau statue that the visitor
 * is currently standing in front of and facing. Pure, allocation-light, and
 * driven on a throttled interval outside `useFrame`.
 */
export function findFacingProximityTarget(
  pose: Pick<CameraPose, 'position' | 'yaw'>,
  slots: readonly (BoothWithCategory | null)[],
  anchorBySlot: ReadonlyMap<number, SlotAnchor>,
  heroPosition: readonly [number, number, number] = HERO_WORLD_POSITION
): ProximityTarget {
  const camX = pose.position[0];
  const camZ = pose.position[2];
  const fwdX = -Math.sin(pose.yaw);
  const fwdZ = -Math.cos(pose.yaw);

  let best: ProximityTarget = null;
  let bestScore = -Infinity;

  // Evaluate Hero centerpiece Joseph Plateau first.
  const heroDx = heroPosition[0] - camX;
  const heroDz = heroPosition[2] - camZ;
  const heroDist = Math.hypot(heroDx, heroDz);
  if (heroDist <= HERO_PROXIMITY_DISTANCE_M) {
    const heroDot =
      heroDist > 1e-4 ? (fwdX * heroDx + fwdZ * heroDz) / heroDist : 1;
    if (heroDot >= HERO_FACING_MIN_DOT) {
      best = { kind: 'hero', distanceM: heroDist };
      // Slight preference bonus when directly facing the centerpiece statue.
      bestScore = heroDot - heroDist * 0.1 + 0.15;
    }
  }

  for (let slotIndex = 0; slotIndex < slots.length; slotIndex += 1) {
    const booth = slots[slotIndex];
    if (!booth) continue;
    const anchor = anchorBySlot.get(slotIndex);
    if (!anchor) continue;

    const dx = anchor.position[0] - camX;
    const dz = anchor.position[2] - camZ;
    const dist = Math.hypot(dx, dz);
    if (dist > BOOTH_PROXIMITY_DISTANCE_M) continue;

    const dot = dist > 1e-4 ? (fwdX * dx + fwdZ * dz) / dist : 1;
    if (dot < BOOTH_FACING_MIN_DOT) continue;

    const score = dot - dist * 0.14;
    if (score > bestScore) {
      bestScore = score;
      best = { kind: 'booth', booth, slotIndex, distanceM: dist };
    }
  }

  return best;
}

export type InspectTapIntent =
  | { kind: 'hero' }
  | { kind: 'booth'; boothId: string; target: 'poster' | 'model' };

/**
 * Whether a tap on a booth, its poster, or the hero statue is close enough to
 * open details. Tapping from across the hall must not open anything: the
 * visitor has to walk up to the work first. Distance only (no facing cone):
 * a tap already proves the visitor is looking at the object.
 */
export function isInspectIntentInRange(
  intent: InspectTapIntent,
  position: readonly [number, number, number],
  slots: readonly (BoothWithCategory | null)[],
  anchorBySlot: ReadonlyMap<number, SlotAnchor>,
  heroPosition: readonly [number, number, number] = HERO_WORLD_POSITION
): boolean {
  if (intent.kind === 'hero') {
    return (
      Math.hypot(heroPosition[0] - position[0], heroPosition[2] - position[2]) <=
      HERO_PROXIMITY_DISTANCE_M
    );
  }

  const slotIndex = slots.findIndex((booth) => booth?.id === intent.boothId);
  if (slotIndex < 0) return false;
  const anchor = anchorBySlot.get(slotIndex);
  if (!anchor) return false;

  // A poster hangs on the wall behind its pedestal, so count either as "near".
  const nearModel =
    Math.hypot(anchor.position[0] - position[0], anchor.position[2] - position[2]) <=
    BOOTH_PROXIMITY_DISTANCE_M;
  if (nearModel) return true;
  if (intent.target !== 'poster') return false;
  return (
    Math.hypot(
      anchor.posterPosition[0] - position[0],
      anchor.posterPosition[2] - position[2]
    ) <= BOOTH_PROXIMITY_DISTANCE_M
  );
}

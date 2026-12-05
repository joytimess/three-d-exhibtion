import { describe, expect, it } from 'vitest';
import type { SeatAnchorC } from '@/lib/three/layoutCRegistry';
import {
  SEAT_SITTING_FORWARD_OFFSET_M,
  SEAT_TRIGGER_DISTANCE_M,
  computeSeatApproachPoint,
  computeSeatStandPose,
  computeSeatedPosition,
  computeSitCameraPose,
  horizontalDistance,
  resolveSeatFacingYaw,
} from '@/lib/three/seatFlow';

const lounge01: SeatAnchorC = {
  id: 'Seat_Lounge_01',
  position: [-18.7, 0.45, -13.9],
  nodeYaw: -Math.PI / 2,
};
const lounge04: SeatAnchorC = {
  id: 'Seat_Lounge_04',
  position: [-16.1, 0.45, -17.92],
  nodeYaw: 0,
};
const bench01: SeatAnchorC = {
  id: 'Seat_Bench_01',
  position: [18.256, 0.45, -17.841],
  nodeYaw: (-35 * Math.PI) / 180,
};
const bench02: SeatAnchorC = {
  id: 'Seat_Bench_02',
  position: [18.944, 0.45, -17.359],
  nodeYaw: (-35 * Math.PI) / 180,
};

describe('seat flow geometry (PRD FR-03)', () => {
  it('lounge seats face the coffee table (+X for 01..03, +Z for 04)', () => {
    const a = computeSeatApproachPoint(lounge01);
    expect(a.x).toBeCloseTo(-18.15, 2);
    expect(a.z).toBeCloseTo(-13.9, 2);
    const b = computeSeatApproachPoint(lounge04);
    expect(b.x).toBeCloseTo(-16.1, 2);
    expect(b.z).toBeCloseTo(-17.37, 2);
  });

  it('approach point is within trigger distance', () => {
    const a = computeSeatApproachPoint(lounge01);
    expect(horizontalDistance(a.x, a.z, -18.7, -13.9)).toBeLessThanOrEqual(
      SEAT_TRIGGER_DISTANCE_M
    );
  });

  it('sit camera shifts forward on deep Lounge cushions at absolute 1.18 m', () => {
    const sit01 = computeSitCameraPose(lounge01);
    expect(sit01.position[0]).toBeCloseTo(
      -18.7 + (SEAT_SITTING_FORWARD_OFFSET_M.Seat_Lounge_01 ?? 0),
      3
    );
    expect(sit01.position[1]).toBe(1.18);
    expect(sit01.position[2]).toBeCloseTo(-13.9, 3);

    const sit04 = computeSeatedPosition(lounge04);
    expect(sit04[0]).toBeCloseTo(-16.1, 3);
    expect(sit04[2]).toBeCloseTo(
      -17.92 + (SEAT_SITTING_FORWARD_OFFSET_M.Seat_Lounge_04 ?? 0),
      3
    );
  });

  it('stand pose steps cleanly clear of Lounge sofa collider at 1.6 m', () => {
    const p = computeSeatStandPose(lounge01, null);
    expect(p.position[0]).toBeCloseTo(-17.8, 2);
    expect(p.position[1]).toBe(1.6);
  });

  it('bench stand poses land completely outside the bench Collider_Wall AABB [17.7..19.5] x [-18.3..-16.9]', () => {
    const isInsideBenchAabbWithMargin = (x: number, z: number) =>
      x >= 17.7 - 0.25 && x <= 19.5 + 0.25 && z >= -18.3 - 0.25 && z <= -16.9 + 0.25;

    for (const bench of [bench01, bench02]) {
      const stand = computeSeatStandPose(bench, null);
      expect(stand.position[1]).toBe(1.6);
      expect(isInsideBenchAabbWithMargin(stand.position[0], stand.position[2])).toBe(false);
    }
  });

  it('facing yaw wraps into (-π, π]', () => {
    const y = resolveSeatFacingYaw({ ...lounge04, nodeYaw: Math.PI });
    expect(y).toBeGreaterThan(-Math.PI);
    expect(y).toBeLessThanOrEqual(Math.PI);
  });
});

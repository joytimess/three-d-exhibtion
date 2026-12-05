import { describe, expect, it } from 'vitest';
import type { SeatAnchorC } from '@/lib/three/layoutCRegistry';
import {
  SEAT_TRIGGER_DISTANCE_M,
  computeSeatApproachPoint,
  computeSeatStandPose,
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

  it('sit camera at absolute 1.18 m', () => {
    expect(computeSitCameraPose(lounge01).position).toEqual([-18.7, 1.18, -13.9]);
  });

  it('stand pose 0.6 m in front at 1.6 m', () => {
    const p = computeSeatStandPose(lounge01, null);
    expect(p.position[0]).toBeCloseTo(-18.1, 2);
    expect(p.position[1]).toBe(1.6);
  });

  it('facing yaw wraps into (-π, π]', () => {
    const y = resolveSeatFacingYaw({ ...lounge04, nodeYaw: Math.PI });
    expect(y).toBeGreaterThan(-Math.PI);
    expect(y).toBeLessThanOrEqual(Math.PI);
  });
});

import { describe, expect, it } from 'vitest';
import { chatBubbleAnchorY, nametagAnchorY } from '@/lib/three/bubbleTexture';
import { resolveRemoteAvatarTarget } from '@/lib/multiplayer/avatarMotion';
import type { SeatNodeId } from '@/lib/three/layoutCContract';
import type { SeatAnchorC } from '@/lib/three/layoutCRegistry';

const seats = {
  Seat_Lounge_04: {
    id: 'Seat_Lounge_04',
    position: [-16.1, 0.45, -17.92],
    nodeYaw: 0,
  },
  Seat_Bench_01: {
    id: 'Seat_Bench_01',
    position: [18.256, 0.45, -17.841],
    nodeYaw: (-35 * Math.PI) / 180,
  },
} as Record<SeatNodeId, SeatAnchorC>;

const blank = { x: 0, y: 0, z: 0, yaw: 0 };

describe('Plan-03 Task 6: seat-anchored remote avatars and state-aware anchors', () => {
  it('sitting snaps to the seat with Lounge forward leg-clearance offset at floor level', () => {
    const t = resolveRemoteAvatarTarget(
      { x: 3, z: 3, yaw: 0, state: 'sitting', seatId: 'Seat_Lounge_04' },
      seats,
      { ...blank }
    );

    expect(t.x).toBeCloseTo(-16.1, 3);
    expect(t.y).toBe(0);
    // Shifted +0.24 m along +Z so shins clear the Lounge sofa front cushion lip.
    expect(t.z).toBeCloseTo(-17.68, 3);
    // Seat_Lounge_04 carries the +PI facing correction (plan-02 seatFlow).
    expect(Math.abs(t.yaw)).toBeCloseTo(Math.PI);

    // Bench seats keep zero extra forward offset because their plank edge is 0.24 m.
    const b = resolveRemoteAvatarTarget(
      { x: 0, z: 0, yaw: 0, state: 'sitting', seatId: 'Seat_Bench_01' },
      seats,
      { ...blank }
    );
    expect(b.x).toBeCloseTo(18.256, 3);
    expect(b.y).toBe(0);
    expect(b.z).toBeCloseTo(-17.841, 3);
  });

  it('standing uses the broadcast pose with y = 0', () => {
    expect(
      resolveRemoteAvatarTarget(
        { x: 1, z: 2, yaw: 0.5, state: 'walking', seatId: null },
        seats,
        { x: 0, y: 9, z: 0, yaw: 0 }
      )
    ).toEqual({ x: 1, y: 0, z: 2, yaw: 0.5 });
  });

  it('sitting on a missing or unknown seat falls back to the pose', () => {
    expect(
      resolveRemoteAvatarTarget(
        { x: 1, z: 2, yaw: 0, state: 'sitting', seatId: null },
        seats,
        { ...blank }
      ).x
    ).toBe(1);
    expect(
      resolveRemoteAvatarTarget(
        { x: 1, z: 2, yaw: 0, state: 'sitting', seatId: 'Seat_Lounge_01' },
        null,
        { ...blank }
      ).x
    ).toBe(1);
  });

  it('nametag and bubble anchors drop 0.44 m when sitting', () => {
    expect(nametagAnchorY('idle')).toBe(1.92);
    expect(nametagAnchorY('walking')).toBe(1.92);
    expect(nametagAnchorY('sitting')).toBe(1.48);
    expect(chatBubbleAnchorY('sitting')).toBeCloseTo(1.88);
  });
});

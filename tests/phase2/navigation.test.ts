import { describe, expect, it } from 'vitest';
import {
  clampWalkBounds,
  resolveWalkClickTarget,
  type RayHitInfo,
} from '@/lib/three/navigation';
import type { WalkBounds } from '@/lib/three/layoutC';

const CORRIDOR_BOUNDS: WalkBounds = {
  minX: -2.6,
  maxX: 2.6,
  minZ: -23.2,
  maxZ: 7.2,
};

describe('Task 6: Non-VR Walkaround Collision & Bounds Resolver', () => {
  describe('resolveWalkClickTarget', () => {
    it('returns null when Collider_Wall blocks Nav_Floor in front of it', () => {
      const hits: RayHitInfo[] = [
        { objectName: 'Nav_Floor', point: { x: 1, y: 0, z: -5 }, distance: 5.0 },
        {
          objectName: 'Collider_Wall',
          point: { x: 1, y: 1, z: -2 },
          distance: 2.0,
        },
      ];

      expect(resolveWalkClickTarget(hits, CORRIDOR_BOUNDS)).toBeNull();
    });

    it('returns null when clicking a booth model or poster directly', () => {
      const hits: RayHitInfo[] = [
        {
          objectName: 'Slot_Model_01',
          point: { x: -4, y: 1.4, z: -3 },
          distance: 3.1,
        },
        { objectName: 'Nav_Floor', point: { x: -4, y: 0, z: -4 }, distance: 4.5 },
      ];

      expect(resolveWalkClickTarget(hits, CORRIDOR_BOUNDS)).toBeNull();
    });

    it('resolves Nav_Floor click to standing eye height clamped inside walk bounds', () => {
      const hits: RayHitInfo[] = [
        {
          objectName: 'Nav_Floor',
          point: { x: 1.2, y: 0, z: -6.5 },
          distance: 4.2,
        },
      ];

      expect(resolveWalkClickTarget(hits, CORRIDOR_BOUNDS)).toEqual([1.2, 1.6, -6.5]);

      const edgeClick: RayHitInfo[] = [
        {
          objectName: 'Nav_Floor',
          point: { x: 5.2, y: 0, z: -6.5 },
          distance: 4.2,
        },
      ];
      const clamped = resolveWalkClickTarget(edgeClick, CORRIDOR_BOUNDS);
      expect(clamped).not.toBeNull();
      expect(clamped![0]).toBeLessThanOrEqual(2.6);
      expect(clamped![0]).toBeGreaterThanOrEqual(-2.6);
    });

    it('resolves Waypoint_XX click to standing eye height at waypoint coordinates', () => {
      const hits: RayHitInfo[] = [
        {
          objectName: 'Waypoint_02',
          point: { x: 0, y: 0.05, z: -9 },
          distance: 6.0,
        },
      ];

      expect(resolveWalkClickTarget(hits, CORRIDOR_BOUNDS)).toEqual([0, 1.6, -9]);
    });

    it('returns null when no hits are provided', () => {
      expect(resolveWalkClickTarget([], CORRIDOR_BOUNDS)).toBeNull();
    });
  });

  describe('clampWalkBounds', () => {
    it('clamps x and z inside provided WalkBounds', () => {
      const deep = clampWalkBounds(10, -999, CORRIDOR_BOUNDS);
      expect(deep.x).toBe(2.6);
      expect(deep.z).toBeCloseTo(-23.2, 4);

      const lobbyBack = clampWalkBounds(-10, 50, CORRIDOR_BOUNDS);
      expect(lobbyBack.x).toBe(-2.6);
      expect(lobbyBack.z).toBeCloseTo(7.2, 4);
    });
  });
});

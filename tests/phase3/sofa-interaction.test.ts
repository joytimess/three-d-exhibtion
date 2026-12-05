import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  computeSitPose,
  computeStandPose,
  findSeatAnchor,
} from '@/lib/three/sofa';

// Seat pick, walk and stand-up behaviour moved to SofaInteraction + the
// locomotion state machine (plan-02 Tasks 2, 3, 9); the DOM-listener component
// test and resolveSeatClickHit were removed in plan-02 Task 4.

describe('Task 4: Sofa Sitting Interaction (Seat_XX, 1.18m <-> 1.6m)', () => {
  describe('computeSitPose', () => {
    it('places eye height at 1.18m at seat coordinates with seat yaw (FR-013)', () => {
      const pose = computeSitPose([2, 0, -6], Math.PI);
      expect(pose.position).toEqual([2, 1.18, -6]);
      expect(pose.eyeHeight).toBe(1.18);
      expect(pose.yaw).toBe(Math.PI);
    });

    it('uses an absolute eye height, not seat.y + offset', () => {
      expect(computeSitPose([0, 0.45, 0], 0).position[1]).toBe(1.18);
    });
  });

  describe('computeStandPose', () => {
    it('restores standing eye height 1.6m and steps 0.6m forward into the corridor', () => {
      const stand = computeStandPose([2, 1.15, -6], Math.PI);
      expect(stand.eyeHeight).toBe(1.6);
      expect(stand.position[1]).toBe(1.6);
      expect(stand.position[0]).toBeCloseTo(2, 5);
      expect(stand.position[2]).toBeCloseTo(-5.4, 5);

      const stepDistance = Math.hypot(
        stand.position[0] - 2,
        stand.position[2] - -6
      );
      expect(stepDistance).toBeCloseTo(0.6, 5);
    });

    it('steps along -Z when seatRotationY is 0 and clamps inside walkBounds when supplied', () => {
      const stand = computeStandPose([0, 1.15, -6], 0, {
        minX: -2.6,
        maxX: 2.6,
        minZ: -11.2,
        maxZ: 7.2,
      });
      expect(stand.eyeHeight).toBe(1.6);
      expect(stand.position[0]).toBeCloseTo(0, 5);
      expect(stand.position[1]).toBe(1.6);
      expect(stand.position[2]).toBeCloseTo(-6.6, 5);
    });
  });

  describe('findSeatAnchor', () => {
    it('finds Seat_01 ancestor even when child mesh is named Collider_Wall (Greybox contract)', () => {
      const seatGroup = new THREE.Group();
      seatGroup.name = 'Seat_01';
      seatGroup.position.set(2, 0, -6);
      seatGroup.rotation.set(0, Math.PI, 0);

      const sofaMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 0.5, 0.7),
        new THREE.MeshBasicMaterial()
      );
      sofaMesh.name = 'Collider_Wall';
      seatGroup.add(sofaMesh);
      seatGroup.updateMatrixWorld(true);

      expect(findSeatAnchor(sofaMesh)).toBe(seatGroup);

      sofaMesh.geometry.dispose();
      (sofaMesh.material as THREE.Material).dispose();
    });
  });
});

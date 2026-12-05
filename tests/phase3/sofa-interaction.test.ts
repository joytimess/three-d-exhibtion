import React from 'react';
import * as THREE from 'three';
import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  computeSitPose,
  computeStandPose,
  findSeatAnchor,
  resolveSeatClickHit,
} from '@/lib/three/sofa';
import { SofaInteraction } from '@/components/three/SofaInteraction';
import { useMultiplayerStore } from '@/stores/multiplayerStore';

const mockThreeState = {
  camera: new THREE.PerspectiveCamera(70, 1, 0.1, 100),
  gl: { domElement: document.createElement('canvas') },
  scene: new THREE.Scene(),
};

vi.mock('@react-three/fiber', () => ({
  useThree: () => mockThreeState,
}));

describe('Task 4: Sofa Sitting Interaction (Seat_XX, 1.15m <-> 1.6m)', () => {
  beforeEach(() => {
    useMultiplayerStore.getState().reset();
    useMultiplayerStore.getState().setLocalPlayer({
      id: 'local-1',
      nickname: 'Pengunjung',
      avatarPreset: 'cyan',
    });
    mockThreeState.scene = new THREE.Scene();
    mockThreeState.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 100);
    mockThreeState.camera.position.set(0, 1.6, 0);
    mockThreeState.camera.lookAt(0, 0.25, -6);
    mockThreeState.camera.updateMatrixWorld(true);
    mockThreeState.gl.domElement = document.createElement('canvas');
    mockThreeState.gl.domElement.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 800,
        height: 600,
        right: 800,
        bottom: 600,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
  });

  afterEach(() => {
    useMultiplayerStore.getState().reset();
  });

  describe('computeSitPose', () => {
    it('places eye height at 1.15m at seat coordinates with seat yaw (FR-013)', () => {
      const pose = computeSitPose([2, 0, -6], Math.PI);
      expect(pose.position).toEqual([2, 1.15, -6]);
      expect(pose.eyeHeight).toBe(1.15);
      expect(pose.yaw).toBe(Math.PI);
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

  describe('findSeatAnchor & resolveSeatClickHit', () => {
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

      const hit = resolveSeatClickHit([{ object: sofaMesh, distance: 3.0 }]);
      expect(hit).not.toBeNull();
      expect(hit!.seatId).toBe('Seat_01');
      expect(hit!.position[0]).toBeCloseTo(2, 5);
      expect(hit!.position[1]).toBeCloseTo(1.15, 5);
      expect(hit!.position[2]).toBeCloseTo(-6, 5);
      expect(Math.abs(hit!.yaw)).toBeCloseTo(Math.PI, 5);

      sofaMesh.geometry.dispose();
      (sofaMesh.material as THREE.Material).dispose();
    });

    it('returns null when an unrelated Collider_Wall blocks the ray in front of the sofa', () => {
      const wallMesh = new THREE.Mesh();
      wallMesh.name = 'Collider_Wall';

      const seatGroup = new THREE.Group();
      seatGroup.name = 'Seat_01';
      const seatChild = new THREE.Mesh();
      seatChild.name = 'Seat_Cushion';
      seatGroup.add(seatChild);

      const hit = resolveSeatClickHit([
        { object: seatChild, distance: 5.0 },
        { object: wallMesh, distance: 2.0 },
      ]);
      expect(hit).toBeNull();
    });
  });

  describe('SofaInteraction component', () => {
    it('transitions localPlayer state to sitting on Seat_01 click and back to idle on Nav_Floor click', () => {
      const seatGroup = new THREE.Group();
      seatGroup.name = 'Seat_01';
      seatGroup.position.set(0, 0, -6);
      const sofaMesh = new THREE.Mesh(
        new THREE.BoxGeometry(2, 1, 1),
        new THREE.MeshBasicMaterial()
      );
      sofaMesh.name = 'Collider_Wall';
      sofaMesh.position.set(0, 0.5, 0);
      seatGroup.add(sofaMesh);
      mockThreeState.scene.add(seatGroup);

      const floorMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(12, 12),
        new THREE.MeshBasicMaterial()
      );
      floorMesh.name = 'Nav_Floor';
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.set(0, 0, -6);
      mockThreeState.scene.add(floorMesh);
      mockThreeState.scene.updateMatrixWorld(true);

      const onSit = vi.fn();
      const onStand = vi.fn();

      const { unmount } = render(
        React.createElement(SofaInteraction, { onSit, onStand })
      );

      const canvas = mockThreeState.gl.domElement;

      // Click center of canvas -> ray hits Seat_01 sofa directly ahead at (0, 0.5, -6)
      canvas.dispatchEvent(
        new MouseEvent('pointerdown', { button: 0, clientX: 400, clientY: 300 })
      );
      window.dispatchEvent(
        new MouseEvent('pointerup', { button: 0, clientX: 400, clientY: 300 })
      );

      expect(onSit).toHaveBeenCalledTimes(1);
      expect(onSit).toHaveBeenCalledWith(
        'Seat_01',
        expect.objectContaining({
          position: [0, 1.15, -6],
        })
      );
      expect(useMultiplayerStore.getState().localPlayer?.state).toBe('sitting');
      expect(useMultiplayerStore.getState().localPlayer?.seatId).toBe('Seat_01');

      // Now move sofa out of ray and click Nav_Floor -> stands up atomically to idle
      seatGroup.position.set(5, 0, -6);
      seatGroup.updateMatrixWorld(true);

      canvas.dispatchEvent(
        new MouseEvent('pointerdown', { button: 0, clientX: 400, clientY: 300 })
      );
      window.dispatchEvent(
        new MouseEvent('pointerup', { button: 0, clientX: 400, clientY: 300 })
      );

      expect(onStand).toHaveBeenCalledTimes(1);
      expect(useMultiplayerStore.getState().localPlayer?.state).toBe('idle');
      expect(useMultiplayerStore.getState().localPlayer?.seatId).toBeNull();

      unmount();
      sofaMesh.geometry.dispose();
      (sofaMesh.material as THREE.Material).dispose();
      floorMesh.geometry.dispose();
      (floorMesh.material as THREE.Material).dispose();
    });
  });
});

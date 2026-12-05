import * as THREE from 'three';
import { describe, it, expect } from 'vitest';
import {
  BOOTH_ACTIVE_RADIUS_M,
  BOOTH_PLACEHOLDER_RADIUS_M,
  buildRuntimeWaypoints,
  clampWalkBounds,
  computeFrontOfSlotPose,
  extractLayoutCAnchors,
  getBoothLoadZoneByDistance,
} from '@/lib/three/layoutC';
import { parseVrGazeTarget } from '@/components/three/VrWorldPanels';
import { resolveDeepLinkSpawnPose } from '@/lib/exhibition/directory';
import type { BoothWithCategory } from '@/types/database';

function makeSyntheticLayoutC(): THREE.Group {
  const root = new THREE.Group();

  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(20, 0.1, 40),
    new THREE.MeshBasicMaterial()
  );
  floor.name = 'Nav_Floor';
  floor.position.set(0, -0.05, 0);
  root.add(floor);

  const slot1 = new THREE.Object3D();
  slot1.name = 'Slot_Model_01';
  slot1.position.set(4, 1, -3);
  slot1.rotation.set(0, -Math.PI / 2, 0);
  root.add(slot1);

  const poster1 = new THREE.Object3D();
  poster1.name = 'Slot_Poster_01';
  poster1.position.set(4.6, 2, -3);
  poster1.rotation.set(0, -Math.PI / 2, 0);
  root.add(poster1);

  const slot32 = new THREE.Object3D();
  slot32.name = 'Slot_Model_32';
  slot32.position.set(-4, 1, 12);
  slot32.rotation.set(0, Math.PI / 2, 0);
  root.add(slot32);

  root.updateMatrixWorld(true);
  return root;
}

describe('M4.2 Layout C anchors, walk bounds, waypoints and load zones', () => {
  it('extracts slot anchors and inset Nav_Floor walkBounds', () => {
    const root = makeSyntheticLayoutC();
    const { slots, walkBounds } = extractLayoutCAnchors(root);

    expect(slots.map((s) => s.slotIndex)).toEqual([0, 31]);
    expect(slots[0].position[0]).toBeCloseTo(4, 5);
    expect(slots[0].position[1]).toBeCloseTo(1, 5);
    expect(slots[0].position[2]).toBeCloseTo(-3, 5);
    expect(slots[0].posterPosition[0]).toBeCloseTo(4.6, 5);

    expect(walkBounds.minX).toBeCloseTo(-9.7, 5);
    expect(walkBounds.maxX).toBeCloseTo(9.7, 5);
    expect(walkBounds.minZ).toBeCloseTo(-19.7, 5);
    expect(walkBounds.maxZ).toBeCloseTo(19.7, 5);
  });

  it('clamps coordinates to WalkBounds', () => {
    const bounds = { minX: -9.7, maxX: 9.7, minZ: -19.7, maxZ: 19.7 };
    expect(clampWalkBounds(100, -100, bounds)).toEqual({ x: 9.7, z: -19.7 });
    expect(clampWalkBounds(-2, 5, bounds)).toEqual({ x: -2, z: 5 });
  });

  it('computes front-of-slot pose 1.8m away at y=1.6m facing the slot', () => {
    const root = makeSyntheticLayoutC();
    const { slots } = extractLayoutCAnchors(root);
    const pose = computeFrontOfSlotPose(slots[0]);

    const dx = pose.position[0] - slots[0].position[0];
    const dz = pose.position[2] - slots[0].position[2];
    expect(Math.hypot(dx, dz)).toBeCloseTo(1.8, 5);
    expect(pose.position[1]).toBeCloseTo(1.6, 5);
  });

  it('builds Waypoint_Slot_01..32 compatible with parseVrGazeTarget', () => {
    const root = makeSyntheticLayoutC();
    const { slots } = extractLayoutCAnchors(root);
    const waypoints = buildRuntimeWaypoints(slots);
    expect(waypoints[0].name).toBe('Waypoint_Slot_01');
    expect(waypoints[1].name).toBe('Waypoint_Slot_32');
    expect(waypoints[0].position[1]).toBeCloseTo(0.02, 5);
    expect(parseVrGazeTarget('Waypoint_Slot_01')).toEqual({
      type: 'waypoint',
      id: 'Waypoint_Slot_01',
    });
  });

  it('classifies load zones by distance (14m active, 22m placeholder, else unloaded)', () => {
    expect(BOOTH_ACTIVE_RADIUS_M).toBe(14);
    expect(BOOTH_PLACEHOLDER_RADIUS_M).toBe(22);
    expect(getBoothLoadZoneByDistance(0)).toBe('active');
    expect(getBoothLoadZoneByDistance(14)).toBe('active');
    expect(getBoothLoadZoneByDistance(14.01)).toBe('placeholder');
    expect(getBoothLoadZoneByDistance(22)).toBe('placeholder');
    expect(getBoothLoadZoneByDistance(22.01)).toBe('unloaded');
  });

  it('deep link returns null when slot has no matching Layout C anchor', () => {
    const root = makeSyntheticLayoutC();
    const { slots } = extractLayoutCAnchors(root);
    const booth: BoothWithCategory = {
      id: 'b-missing-slot',
      owner_id: 'a1',
      title: 'Karya',
      description: 'Deskripsi panjang karya pameran.',
      category_id: 'c1',
      category: { id: 'c1', slug: 'thaumatrope', name: 'Thaumatrope' },
      model_url: 'https://x/m.glb',
      poster_url: 'https://x/p.webp',
      interaction_type: 'static',
      spin_axis: null,
      default_rpm: 0,
      max_rpm: 120,
      status: 'published',
      slot_index: 5,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };
    expect(resolveDeepLinkSpawnPose('b-missing-slot', [booth], slots)).toBeNull();
  });
});

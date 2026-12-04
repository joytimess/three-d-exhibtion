import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  extractSegmentAnchors,
  validateBlenderModule,
  validateNodeNamesForKind,
} from '@/lib/three/blenderContract';

function buildValidGallerySegmentGroup(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'Gallery_Segment';

  const slotPositions: Array<[string, [number, number, number], number]> = [
    ['Slot_Model_01', [-4, 1, -3], Math.PI / 2],
    ['Slot_Model_02', [4, 1, -3], -Math.PI / 2],
    ['Slot_Model_03', [-4, 1, -9], Math.PI / 2],
    ['Slot_Model_04', [4, 1, -9], -Math.PI / 2],
  ];

  for (const [name, pos, rotY] of slotPositions) {
    const node = new THREE.Object3D();
    node.name = name;
    node.position.set(pos[0], pos[1], pos[2]);
    node.rotation.y = rotY;
    root.add(node);
  }

  const posterPositions: Array<[string, [number, number, number], number]> = [
    ['Slot_Poster_01', [-5.85, 2.2, -3], Math.PI / 2],
    ['Slot_Poster_02', [5.85, 2.2, -3], -Math.PI / 2],
    ['Slot_Poster_03', [-5.85, 2.2, -9], Math.PI / 2],
    ['Slot_Poster_04', [5.85, 2.2, -9], -Math.PI / 2],
  ];

  for (const [name, pos, rotY] of posterPositions) {
    const node = new THREE.Object3D();
    node.name = name;
    node.position.set(pos[0], pos[1], pos[2]);
    node.rotation.y = rotY;
    root.add(node);
  }

  const seat = new THREE.Object3D();
  seat.name = 'Seat_01';
  seat.position.set(0, 0, -6);
  seat.rotation.y = Math.PI;
  root.add(seat);

  const wp1 = new THREE.Object3D();
  wp1.name = 'Waypoint_01';
  wp1.position.set(0, 0.02, -3);
  root.add(wp1);

  const wp2 = new THREE.Object3D();
  wp2.name = 'Waypoint_02';
  wp2.position.set(0, 0.02, -9);
  root.add(wp2);

  const navFloor = new THREE.Mesh();
  navFloor.name = 'Nav_Floor';
  root.add(navFloor);

  const colliderWall = new THREE.Mesh();
  colliderWall.name = 'Collider_Wall';
  root.add(colliderWall);

  return root;
}

describe('Phase 5 Task 1: Blender node contract validator & anchor extractor', () => {
  it('validates a complete gallery_segment group with zero missing nodes', () => {
    const group = buildValidGallerySegmentGroup();
    const result = validateBlenderModule(group, 'gallery_segment');

    expect(result).toEqual({ valid: true, missingNodes: [] });
  });

  it('reports exact missing nodes when Slot_Model_04 and Nav_Floor are absent (Review Focus #1)', () => {
    const group = buildValidGallerySegmentGroup();
    const slot4 = group.getObjectByName('Slot_Model_04');
    const navFloor = group.getObjectByName('Nav_Floor');
    expect(slot4).toBeDefined();
    expect(navFloor).toBeDefined();
    if (slot4) group.remove(slot4);
    if (navFloor) group.remove(navFloor);

    const result = validateBlenderModule(group, 'gallery_segment');

    expect(result.valid).toBe(false);
    expect(result.missingNodes).toEqual(['Slot_Model_04', 'Nav_Floor']);
  });

  it('validates start_lobby and end_cap node contracts independently', () => {
    const lobby = new THREE.Group();
    const floor = new THREE.Mesh();
    floor.name = 'Nav_Floor';
    const wall = new THREE.Mesh();
    wall.name = 'Collider_Wall';
    const wp = new THREE.Object3D();
    wp.name = 'Waypoint_01';
    lobby.add(floor, wall, wp);

    expect(validateBlenderModule(lobby, 'start_lobby')).toEqual({
      valid: true,
      missingNodes: [],
    });

    lobby.remove(wp);
    expect(validateBlenderModule(lobby, 'start_lobby')).toEqual({
      valid: false,
      missingNodes: ['Waypoint_*'],
    });

    const endCap = new THREE.Group();
    expect(validateBlenderModule(endCap, 'end_cap')).toEqual({
      valid: false,
      missingNodes: ['Collider_Wall'],
    });

    const capWall = new THREE.Mesh();
    capWall.name = 'Collider_Wall';
    endCap.add(capWall);
    expect(validateBlenderModule(endCap, 'end_cap')).toEqual({
      valid: true,
      missingNodes: [],
    });
  });

  it('extracts world-space coordinates and Y rotations for slots, seats, and waypoints', () => {
    const root = buildValidGallerySegmentGroup();
    // Offset root in world space to confirm world-space extraction (not local-only)
    root.position.set(0, 0, -12);

    const anchors = extractSegmentAnchors(root);

    expect(anchors.slotModels.Slot_Model_01.position).toEqual([-4, 1, -15]);
    expect(anchors.slotModels.Slot_Model_01.rotationY).toBeCloseTo(Math.PI / 2, 5);
    expect(anchors.slotModels.Slot_Model_04.position).toEqual([4, 1, -21]);
    expect(anchors.slotModels.Slot_Model_04.rotationY).toBeCloseTo(-Math.PI / 2, 5);

    expect(anchors.slotPosters.Slot_Poster_02.position).toEqual([5.85, 2.2, -15]);
    expect(anchors.slotPosters.Slot_Poster_02.rotationY).toBeCloseTo(-Math.PI / 2, 5);

    expect(anchors.seats).toHaveLength(1);
    expect(anchors.seats[0].id).toBe('Seat_01');
    expect(anchors.seats[0].position).toEqual([0, 0, -18]);
    expect(Math.abs(anchors.seats[0].rotationY)).toBeCloseTo(Math.PI, 5);

    expect(anchors.waypoints.map((w) => w.id)).toEqual(['Waypoint_01', 'Waypoint_02']);
    expect(anchors.waypoints[0].position).toEqual([0, 0.02, -15]);
    expect(anchors.waypoints[1].position).toEqual([0, 0.02, -21]);
  });

  it('accepts Blender duplicate suffix names like Collider_Wall.001 or Nav_Floor_01 during validation', () => {
    const res = validateNodeNamesForKind(
      ['Nav_Floor', 'Collider_Wall.001', 'Waypoint_01'],
      'start_lobby'
    );
    expect(res).toEqual({ valid: true, missingNodes: [] });
  });
});

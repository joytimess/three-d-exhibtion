import React from 'react';
import { render } from '@testing-library/react';
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ARCHITECTURE_MODULE_URLS } from '@/lib/three/blenderContract';

const { useGLTFMock } = vi.hoisted(() => ({
  useGLTFMock: vi.fn(),
}));

vi.mock('@react-three/drei', () => ({
  useGLTF: Object.assign(useGLTFMock, {
    preload: vi.fn(),
    clear: vi.fn(),
  }),
  Text: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('text', null, children),
}));

import { ModularArchitecture } from '@/components/three/ModularArchitecture';

function makeMockLobbyGltf() {
  const scene = new THREE.Group();
  scene.name = 'Start_Lobby_Scene';

  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(12, 0.1, 8),
    new THREE.MeshStandardMaterial({ color: '#1e293b' })
  );
  floor.name = 'Nav_Floor';

  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(12, 5, 0.2),
    new THREE.MeshStandardMaterial({ color: '#334155' })
  );
  wall.name = 'Collider_Wall';

  const wp = new THREE.Object3D();
  wp.name = 'Waypoint_01';
  wp.position.set(0, 0.02, 4);

  scene.add(floor, wall, wp);
  return { scene };
}

function makeMockSegmentGltf() {
  const scene = new THREE.Group();
  scene.name = 'Gallery_Segment_Scene';

  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(12, 0.1, 12),
    new THREE.MeshStandardMaterial({ color: '#1e293b' })
  );
  floor.name = 'Nav_Floor';
  floor.position.set(0, -0.05, -6);

  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 5, 12),
    new THREE.MeshStandardMaterial({ color: '#334155' })
  );
  wall.name = 'Collider_Wall';
  wall.position.set(-6.1, 2.5, -6);

  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 1.4),
    new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.22,
    })
  );
  glass.name = 'Window_Glass';

  scene.add(floor, wall, glass);

  const slots: Array<[string, [number, number, number]]> = [
    ['Slot_Model_01', [-4, 1, -3]],
    ['Slot_Model_02', [4, 1, -3]],
    ['Slot_Model_03', [-4, 1, -9]],
    ['Slot_Model_04', [4, 1, -9]],
    ['Slot_Poster_01', [-5.85, 2.2, -3]],
    ['Slot_Poster_02', [5.85, 2.2, -3]],
    ['Slot_Poster_03', [-5.85, 2.2, -9]],
    ['Slot_Poster_04', [5.85, 2.2, -9]],
  ];
  for (const [name, pos] of slots) {
    const empty = new THREE.Object3D();
    empty.name = name;
    empty.position.set(pos[0], pos[1], pos[2]);
    scene.add(empty);
  }

  const seat = new THREE.Object3D();
  seat.name = 'Seat_01';
  seat.position.set(0, 0, -6);
  scene.add(seat);

  const wp1 = new THREE.Object3D();
  wp1.name = 'Waypoint_01';
  wp1.position.set(0, 0.02, -3);
  const wp2 = new THREE.Object3D();
  wp2.name = 'Waypoint_02';
  wp2.position.set(0, 0.02, -9);
  scene.add(wp1, wp2);

  return { scene };
}

function makeMockEndCapGltf() {
  const scene = new THREE.Group();
  scene.name = 'End_Cap_Scene';

  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(12, 5, 0.2),
    new THREE.MeshStandardMaterial({ color: '#1e293b' })
  );
  wall.name = 'Collider_Wall';
  scene.add(wall);
  return { scene };
}

describe('Phase 5 Task 2: ModularArchitecture (Blender swap + InstancedMesh + fallback)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useGLTFMock.mockImplementation((url: string) => {
      if (url === ARCHITECTURE_MODULE_URLS.start_lobby) {
        return makeMockLobbyGltf();
      }
      if (url === ARCHITECTURE_MODULE_URLS.gallery_segment) {
        return makeMockSegmentGltf();
      }
      if (url === ARCHITECTURE_MODULE_URLS.end_cap) {
        return makeMockEndCapGltf();
      }
      throw new Error(`Unexpected GLTF url: ${url}`);
    });
  });

  it('renders GreyboxArchitecture directly when architectureMode is "greybox"', () => {
    const { container } = render(
      React.createElement(ModularArchitecture, {
        segmentCount: 2,
        approvedCount: 5,
        architectureMode: 'greybox',
      })
    );

    expect(container.querySelector('[name="Greybox_Gallery_Root"]')).not.toBeNull();
    expect(useGLTFMock).not.toHaveBeenCalled();
  });

  it('automatically falls back to GreyboxArchitecture when GLB loader throws (Review Focus #3)', () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    useGLTFMock.mockImplementation(() => {
      throw new Error('404 Not Found: gallery_segment.glb');
    });

    const { container } = render(
      React.createElement(ModularArchitecture, {
        segmentCount: 3,
        approvedCount: 9,
        architectureMode: 'blender',
      })
    );

    expect(container.querySelector('[name="Greybox_Gallery_Root"]')).not.toBeNull();
    consoleErrorSpy.mockRestore();
  });

  it('falls back to GreyboxArchitecture when a loaded Blender module fails node contract validation', () => {
    const consoleWarnSpy = vi
      .spyOn(console, 'warn')
      .mockImplementation(() => {});
    useGLTFMock.mockImplementation((url: string) => {
      if (url === ARCHITECTURE_MODULE_URLS.gallery_segment) {
        // Missing required Slot_Model_01..04
        return { scene: new THREE.Group() };
      }
      if (url === ARCHITECTURE_MODULE_URLS.start_lobby) {
        return makeMockLobbyGltf();
      }
      return makeMockEndCapGltf();
    });

    const { container } = render(
      React.createElement(ModularArchitecture, {
        segmentCount: 1,
        approvedCount: 1,
        architectureMode: 'blender',
      })
    );

    expect(container.querySelector('[name="Greybox_Gallery_Root"]')).not.toBeNull();
    consoleWarnSpy.mockRestore();
  });

  it('renders instanced Blender segments with exact instance counts (1, 5, 25) and End_Cap at -(S * 12)', () => {
    for (const segCount of [1, 5, 25]) {
      const { container, unmount } = render(
        React.createElement(ModularArchitecture, {
          segmentCount: segCount,
          approvedCount: segCount * 4,
          architectureMode: 'blender',
        })
      );

      expect(container.querySelector('[name="Modular_Gallery_Root"]')).not.toBeNull();

      const instancedMeshes = container.querySelectorAll('instancedmesh');
      // 3 source meshes in mock gallery_segment (Nav_Floor, Collider_Wall, Window_Glass) -> constant draw calls regardless of segCount!
      expect(instancedMeshes.length).toBe(3);

      for (const el of Array.from(instancedMeshes)) {
        expect(el.getAttribute('data-instance-count')).toBe(String(segCount));
      }

      const endCap = container.querySelector('[name="End_Cap"]');
      expect(endCap).not.toBeNull();
      expect(endCap?.getAttribute('position')).toBe(`0,0,${-(segCount * 12)}`);

      // Waypoints and Seats generated for every segment
      const waypoints = container.querySelectorAll('[name^="Waypoint_"]');
      expect(waypoints.length).toBeGreaterThanOrEqual(segCount * 2);
      const seats = container.querySelectorAll('[name^="Seat_"]');
      expect(seats.length).toBe(segCount);

      unmount();
    }
  });
});

import React from 'react';
import { render } from '@testing-library/react';
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ARCHITECTURE_MODULE_URLS } from '@/lib/three/blenderContract';
import { resolveWalkClickTarget } from '@/lib/three/navigation';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import { useVrStore } from '@/stores/vrStore';

const {
  useGLTFMock,
  frameCallbacks,
  threeHolder,
  mockGl,
  stereoRenderSpy,
  stereoSetSizeSpy,
  stereoSetEyeSepSpy,
} = vi.hoisted(() => ({
  useGLTFMock: vi.fn(),
  frameCallbacks: [] as Array<{
    fn: (state: { camera: THREE.PerspectiveCamera; scene: THREE.Scene }, dt: number) => void;
    priority: number;
  }>,
  threeHolder: {
    camera: null as unknown as THREE.PerspectiveCamera,
    scene: null as unknown as THREE.Scene,
  },
  mockGl: {
    setScissorTest: vi.fn(),
    setViewport: vi.fn(),
    setScissor: vi.fn(),
    getSize: vi.fn((target: THREE.Vector2) => target.set(800, 500)),
    domElement: document.createElement('canvas'),
  },
  stereoRenderSpy: vi.fn(),
  stereoSetSizeSpy: vi.fn(),
  stereoSetEyeSepSpy: vi.fn(),
}));

vi.mock('@react-three/drei', () => ({
  useGLTF: Object.assign(useGLTFMock, {
    preload: vi.fn(),
    clear: vi.fn(),
  }),
  Text: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('text', null, children),
}));

vi.mock('@react-three/fiber', () => ({
  useThree: () => ({
    camera: threeHolder.camera,
    scene: threeHolder.scene,
    gl: mockGl,
    size: { width: 800, height: 500 },
  }),
  useFrame: (
    fn: (state: { camera: THREE.PerspectiveCamera; scene: THREE.Scene }, dt: number) => void,
    priority = 0
  ) => {
    frameCallbacks.push({ fn, priority });
  },
}));

vi.mock('three/examples/jsm/effects/StereoEffect.js', () => {
  function MockStereoEffect() {
    return {
      setEyeSeparation: stereoSetEyeSepSpy,
      setSize: stereoSetSizeSpy,
      render: stereoRenderSpy,
    };
  }
  return { StereoEffect: MockStereoEffect };
});

import { ModularArchitecture } from '@/components/three/ModularArchitecture';
import { VrStereoRenderer } from '@/components/three/VrStereoRenderer';

function makeBaseLobbyGltf() {
  const scene = new THREE.Group();
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(12, 0.1, 8),
    new THREE.MeshStandardMaterial()
  );
  floor.name = 'Nav_Floor.001';
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(12, 5, 0.2),
    new THREE.MeshStandardMaterial()
  );
  wall.name = 'Collider_Wall.001';
  const wp = new THREE.Object3D();
  wp.name = 'Waypoint_01';
  wp.position.set(0, 0.02, 4);
  scene.add(floor, wall, wp);
  return { scene };
}

function makeMultiMaterialSegmentGltf() {
  const scene = new THREE.Group();

  // Suffixed Nav_Floor.001
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(12, 0.1, 12),
    new THREE.MeshStandardMaterial()
  );
  floor.name = 'Nav_Floor.001';
  scene.add(floor);

  // Multi-material Collider_Wall group as produced by GLTFLoader when a mesh has >1 material
  const wallGroup = new THREE.Group();
  wallGroup.name = 'Collider_Wall';
  const prim1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 5, 12),
    new THREE.MeshStandardMaterial()
  );
  prim1.name = 'Mesh_Primitive_0';
  const prim2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 5, 12),
    new THREE.MeshStandardMaterial()
  );
  prim2.name = 'Mesh_Primitive_1';
  wallGroup.add(prim1, prim2);
  scene.add(wallGroup);

  // Sofa visual mesh matching actual gallery_segment.glb dimensions (1.74 x 0.67 x 0.74)
  const sofaVisual = new THREE.Mesh(
    new THREE.BoxGeometry(1.74, 0.67, 0.74),
    new THREE.MeshStandardMaterial()
  );
  sofaVisual.name = 'Gallery_Sofa_Visual';
  sofaVisual.position.set(0, 0.335, -6);
  scene.add(sofaVisual);

  for (const name of [
    'Slot_Model_01',
    'Slot_Model_02',
    'Slot_Model_03',
    'Slot_Model_04',
    'Slot_Poster_01',
    'Slot_Poster_02',
    'Slot_Poster_03',
    'Slot_Poster_04',
  ]) {
    const empty = new THREE.Object3D();
    empty.name = name;
    scene.add(empty);
  }

  const seat = new THREE.Object3D();
  seat.name = 'Seat_01';
  seat.position.set(0, 0, -6);
  const wp = new THREE.Object3D();
  wp.name = 'Waypoint_01';
  wp.position.set(0, 0.02, -3);
  scene.add(seat, wp);

  return { scene };
}

function makeEndCapGltf() {
  const scene = new THREE.Group();
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(12, 5, 0.2),
    new THREE.MeshStandardMaterial()
  );
  wall.name = 'Collider_Wall';
  scene.add(wall);
  return { scene };
}

describe('Phase 5 Code Review Important Fixes (RED -> GREEN)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    frameCallbacks.length = 0;
    threeHolder.camera = new THREE.PerspectiveCamera(70, 1.6, 0.1, 250);
    threeHolder.camera.position.set(0, 1.6, 4);
    threeHolder.camera.quaternion.identity();
    threeHolder.scene = new THREE.Scene();
    useExhibitionStore.setState({
      booths: [],
      segmentCount: 1,
      cameraSegment: 0,
      activeModal: 'none',
      selectedBoothId: null,
      cameraReturnPose: null,
    });
    useVrStore.getState().reset();

    useGLTFMock.mockImplementation((url: string) => {
      if (url === ARCHITECTURE_MODULE_URLS.start_lobby) {
        return makeBaseLobbyGltf();
      }
      if (url === ARCHITECTURE_MODULE_URLS.gallery_segment) {
        return makeMultiMaterialSegmentGltf();
      }
      if (url === ARCHITECTURE_MODULE_URLS.end_cap) {
        return makeEndCapGltf();
      }
      throw new Error(`Unexpected url: ${url}`);
    });
  });

  it('Important #1: Seat_XX hit box strictly encloses Gallery_Sofa_Visual (1.74x0.67x0.74) and navigation blocks Gallery_Sofa_Visual', () => {
    const { container } = render(
      React.createElement(ModularArchitecture, {
        segmentCount: 1,
        approvedCount: 1,
        architectureMode: 'blender',
      })
    );

    const seatGroup = container.querySelector('[name="Seat_01"]');
    expect(seatGroup).not.toBeNull();
    const hitBoxGeo = seatGroup?.querySelector('boxgeometry');
    expect(hitBoxGeo).not.toBeNull();

    const argsAttr = hitBoxGeo?.getAttribute('args') ?? '';
    const [w, h, d] = argsAttr.split(',').map(Number);
    // Must strictly exceed Gallery_Sofa_Visual outer envelope (1.74 x 0.67 x 0.74)
    expect(w).toBeGreaterThanOrEqual(1.78);
    expect(h).toBeGreaterThanOrEqual(0.7);
    expect(d).toBeGreaterThanOrEqual(0.8);

    // Defense-in-depth: clicking exposed Gallery_Sofa_Visual must block walking onto Nav_Floor behind it
    const walkTarget = resolveWalkClickTarget(
      [
        {
          objectName: 'Gallery_Sofa_Visual',
          point: { x: 0.86, y: 0.65, z: -6 },
          distance: 2.0,
        },
        {
          objectName: 'Nav_Floor',
          point: { x: 0.86, y: 0, z: -6.2 },
          distance: 2.5,
        },
      ],
      null
    );
    expect(walkTarget).toBeNull();
  });

  it('Important #2: Instant VR deep-link teleport snaps camera on frame 0 without overwriting cameraSegment to 0 or broadcasting lobby pose', () => {
    // Prepare a 4-segment gallery where deep-link target is in Segment 2 (z = -27)
    useExhibitionStore.setState({
      segmentCount: 4,
      cameraSegment: 2,
    });
    useVrStore
      .getState()
      .requestVrTeleport([1.5, 1.6, -27], -Math.PI / 2, true);

    const onPoseChange = vi.fn();
    render(
      React.createElement(VrStereoRenderer, {
        active: true,
        onPoseChange,
      })
    );

    const posePass = frameCallbacks.find((c) => c.priority === -1);
    expect(posePass).toBeDefined();

    // Run Frame 0 (dt = 16ms)
    posePass!.fn({ camera: threeHolder.camera, scene: threeHolder.scene }, 0.016);

    // Camera must already be at deep-link booth on Frame 0 (not stuck at lobby [0, 1.6, 4])
    expect(threeHolder.camera.position.x).toBeCloseTo(1.5, 4);
    expect(threeHolder.camera.position.y).toBeCloseTo(1.6, 4);
    expect(threeHolder.camera.position.z).toBeCloseTo(-27, 4);

    // Initial yaw must face the right-wall booth (-PI/2) before gyro overrides
    const euler = new THREE.Euler().setFromQuaternion(threeHolder.camera.quaternion, 'YXZ');
    expect(euler.y).toBeCloseTo(-Math.PI / 2, 4);

    // Sliding window segment must remain 2 (never reset to 0!)
    expect(useExhibitionStore.getState().cameraSegment).toBe(2);

    // First multiplayer pose broadcast must already be the deep-link coordinates
    expect(onPoseChange).toHaveBeenCalledTimes(1);
    expect(onPoseChange.mock.calls[0][0].position[2]).toBeCloseTo(-27, 4);

    // Pending instant teleport must be cleared cleanly
    expect(useVrStore.getState().pendingTeleport).toBeNull();
  });

  it('Important #3: Suffixed Nav_Floor.001 / Collider_Wall.001 work in navigation and multi-material Collider_Wall parent names survive instancing', () => {
    // 1. Suffixed Nav_Floor.001 is walkable
    const walkHit = resolveWalkClickTarget(
      [
        {
          objectName: 'Nav_Floor.001',
          point: { x: 0.5, y: 0, z: -4 },
          distance: 3.0,
        },
      ],
      { minX: -10, maxX: 10, minZ: -24, maxZ: 10 }
    );
    expect(walkHit).toEqual([0.5, 1.6, -4]);

    // 2. Suffixed Collider_Wall.001 blocks walking onto Nav_Floor behind it
    const blockedHit = resolveWalkClickTarget(
      [
        {
          objectName: 'Collider_Wall.001',
          point: { x: 4, y: 1, z: -3 },
          distance: 1.5,
        },
        {
          objectName: 'Nav_Floor.001',
          point: { x: 4, y: 0, z: -3.2 },
          distance: 2.0,
        },
      ],
      { minX: -10, maxX: 10, minZ: -24, maxZ: 10 }
    );
    expect(blockedHit).toBeNull();

    // 3. Multi-material GLTFLoader child primitives under Collider_Wall preserve Collider_Wall name on instancedMesh
    const { container } = render(
      React.createElement(ModularArchitecture, {
        segmentCount: 2,
        approvedCount: 5,
        architectureMode: 'blender',
      })
    );

    const instancedMeshes = Array.from(container.querySelectorAll('instancedmesh'));
    const colliderInstances = instancedMeshes.filter(
      (el) => el.getAttribute('name') === 'Collider_Wall'
    );
    expect(colliderInstances).toHaveLength(2);
  });
});

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  applyFootprintState,
  buildFootprintMarkerRoot,
} from '@/components/three/FootprintMarker';
import {
  INITIAL_LOCOMOTION,
  type LocomotionState,
  reduceLocomotion,
} from '@/lib/three/locomotionMachine';

// The component module calls useGLTF.preload at import time; the drei hook is
// not needed here, only the pure helpers.
vi.mock('@react-three/drei', () => ({
  useGLTF: Object.assign(() => ({ scene: new THREE.Group() }), {
    preload: vi.fn(),
  }),
}));

/** Fixture from plan-02 Task 7: OBJ_Footprint_Marker lifted 0.015 m above the floor. */
function makeFootprintSource(): THREE.Group {
  const scene = new THREE.Group();
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.01, 0.4),
    new THREE.MeshBasicMaterial()
  );
  mesh.name = 'OBJ_Footprint_Marker';
  mesh.position.y = 0.015;
  scene.add(mesh);
  return scene;
}

function after(state: LocomotionState, event: Parameters<typeof reduceLocomotion>[1]) {
  return reduceLocomotion(state, event);
}

describe('FootprintMarker (plan-02 Task 7)', () => {
  it('a floor tap moves the marker to the tap point and shows it', () => {
    const root = buildFootprintMarkerRoot(makeFootprintSource());
    const s = after(INITIAL_LOCOMOTION, { type: 'FLOOR_TAP', x: 2, z: -5 });

    applyFootprintState(root, s);

    expect(root.name).toBe('Footprint_Marker_Root');
    expect(root.position.toArray()).toEqual([2, 0, -5]);
    expect(root.visible).toBe(true);
  });

  it('arriving hides the marker', () => {
    const root = buildFootprintMarkerRoot(makeFootprintSource());
    let s = after(INITIAL_LOCOMOTION, { type: 'FLOOR_TAP', x: 2, z: -5 });
    applyFootprintState(root, s);

    s = after(s, { type: 'ARRIVED' });
    applyFootprintState(root, s);

    expect(root.visible).toBe(false);
  });

  it('every mesh is flagged raycastIgnore and renders on top', () => {
    const root = buildFootprintMarkerRoot(makeFootprintSource());
    const meshes: THREE.Mesh[] = [];
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) meshes.push(obj);
    });

    expect(meshes.length).toBeGreaterThan(0);
    for (const mesh of meshes) {
      expect(mesh.userData.raycastIgnore).toBe(true);
      expect(mesh.renderOrder).toBe(1);
    }
  });

  it('a ray from above passes through the marker', () => {
    const root = buildFootprintMarkerRoot(makeFootprintSource());
    applyFootprintState(
      root,
      after(INITIAL_LOCOMOTION, { type: 'FLOOR_TAP', x: 2, z: -5 })
    );
    root.updateMatrixWorld(true);

    const raycaster = new THREE.Raycaster(
      new THREE.Vector3(2, 10, -5),
      new THREE.Vector3(0, -1, 0)
    );

    expect(raycaster.intersectObject(root, true)).toEqual([]);
  });
});

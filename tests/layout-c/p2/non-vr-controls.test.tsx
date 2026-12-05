import React from 'react';
import * as THREE from 'three';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NonVrControls } from '@/components/three/NonVrControls';
import type { LayoutCRegistry } from '@/lib/three/layoutCRegistry';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import { useLocomotionStore } from '@/stores/locomotionStore';
import { useNoticeStore } from '@/stores/noticeStore';

const mockThree = {
  camera: new THREE.PerspectiveCamera(70, 1, 0.1, 100),
  gl: { domElement: document.createElement('canvas') },
  scene: new THREE.Scene(),
};
const mockFrame: { cb: ((state: unknown, delta: number) => void) | null } = {
  cb: null,
};

vi.mock('@react-three/fiber', () => ({
  useThree: () => mockThree,
  useFrame: (cb: (state: unknown, delta: number) => void) => {
    mockFrame.cb = cb;
  },
}));

mockThree.gl.domElement.getBoundingClientRect = () =>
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

// Fixture from the plan: flat Nav_Floor at y = 0, Collider_Wall 20 x 3 x 0.5
// with its front face at z = -3 (centre z = -3.25).
const floor = new THREE.Mesh(
  new THREE.BoxGeometry(40, 0.02, 40),
  new THREE.MeshBasicMaterial()
);
floor.name = 'Nav_Floor';
floor.position.set(0, -0.01, 0);
const wall = new THREE.Mesh(
  new THREE.BoxGeometry(20, 3, 0.5),
  new THREE.MeshBasicMaterial()
);
wall.name = 'Collider_Wall';
wall.position.set(0, 1.5, -3.25);
mockThree.scene.add(floor, wall);
mockThree.scene.updateMatrixWorld(true);

// Only colliderWall and seats are read by the controls; the rest of the
// registry is not needed for these cases.
const registry = {
  navFloor: floor,
  colliderWall: wall,
  seats: {},
} as unknown as LayoutCRegistry;

let now = 0;
let unmount: () => void = () => {};

function mount(): void {
  const view = render(React.createElement(NonVrControls, { enabled: true }));
  unmount = view.unmount;
}

function tick(dt: number): void {
  act(() => {
    mockFrame.cb?.({}, dt);
  });
}

function pressKey(code: string): void {
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code }));
  });
}

function pointerDown(x: number, y: number): void {
  act(() => {
    mockThree.gl.domElement.dispatchEvent(
      new MouseEvent('pointerdown', { button: 0, clientX: x, clientY: y })
    );
  });
}

function pointerMove(x: number, y: number): void {
  act(() => {
    window.dispatchEvent(
      new MouseEvent('pointermove', { button: 0, clientX: x, clientY: y })
    );
  });
}

function pointerUp(x: number, y: number): void {
  act(() => {
    window.dispatchEvent(
      new MouseEvent('pointerup', { button: 0, clientX: x, clientY: y })
    );
  });
}

const cam = () => mockThree.camera.position;

describe('NonVrControls locomotion (PRD FR-02)', () => {
  beforeEach(() => {
    now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    mockThree.camera.position.set(0, 1.6, 0);
    mockThree.camera.quaternion.identity();
    mockThree.camera.updateMatrixWorld(true);
    mockFrame.cb = null;
    useExhibitionStore.setState({
      layoutRegistry: registry,
      activeModal: 'none',
      cameraReturnPose: null,
    });
    useLocomotionStore.getState().reset();
    useNoticeStore.setState({ notice: null });
    mount();
  });

  afterEach(() => {
    unmount();
    vi.restoreAllMocks();
  });

  it('W moves forward at 2.8 m/s', () => {
    pressKey('KeyW');
    tick(0.1);
    expect(cam().z).toBeCloseTo(-0.28, 5);
    expect(cam().x).toBeCloseTo(0, 5);
  });

  it('keys typed into a text field do not move the visitor', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    act(() => {
      input.dispatchEvent(
        new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true })
      );
    });
    tick(0.1);
    expect(cam().z).toBeCloseTo(0, 5);
    input.remove();
  });

  it('held keys are cleared on focusin of a text field and on window blur', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);

    pressKey('KeyW');
    act(() => {
      input.focus();
    });
    tick(0.1);
    expect(cam().z).toBeCloseTo(0, 5);

    act(() => {
      input.blur();
    });
    pressKey('KeyW');
    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    tick(0.1);
    expect(cam().z).toBeCloseTo(0, 5);
    input.remove();
  });

  it('a wall stops movement and the visitor stays on the near side', () => {
    cam().z = -2.5;
    pressKey('KeyW');
    for (let i = 0; i < 10; i++) tick(0.1);
    expect(cam().z).toBeGreaterThanOrEqual(-3 + 0.35 - 1e-3);
  });

  it('a short tap on the floor starts AUTO_WALK', () => {
    // The centre ray lands on Collider_Wall in this fixture, so the tap is
    // placed low on the canvas, where the ray reaches Nav_Floor at z ≈ -2.54.
    now = 0;
    pointerDown(400, 570);
    now = 50;
    pointerUp(400, 570);
    expect(useLocomotionStore.getState().mode).toBe('AUTO_WALK');
  });

  it('a long press is not a tap', () => {
    now = 0;
    pointerDown(400, 570);
    now = 250;
    pointerUp(400, 570);
    expect(useLocomotionStore.getState().mode).toBe('FREE');
  });

  it('manual input interrupts AUTO_WALK', () => {
    useLocomotionStore.getState().dispatch({ type: 'FLOOR_TAP', x: 0, z: -2.54 });
    expect(useLocomotionStore.getState().mode).toBe('AUTO_WALK');
    pressKey('KeyA');
    tick(0.1);
    expect(useLocomotionStore.getState().mode).toBe('FREE');
  });

  it('a blocked AUTO_WALK ends and shows the blocked notice', () => {
    // Plan defect: from the origin the wall is reached after ~0.9 s, which
    // leaves no room for the 0.75 s stuck window within 1.0 s. The visitor
    // therefore starts next to the wall, as the wall case above does.
    cam().z = -2.5;
    useLocomotionStore.getState().dispatch({ type: 'FLOOR_TAP', x: 0, z: -6 });
    for (let i = 0; i < 10; i++) tick(0.1);
    expect(useLocomotionStore.getState().mode).toBe('FREE');
    expect(useNoticeStore.getState().notice?.text).toBe(
      'Jalur terhalang, coba titik lain'
    );
  });

  it('translation is locked while sitting, but the view can still turn', () => {
    const store = useLocomotionStore.getState();
    store.dispatch({ type: 'SEAT_APPROACH', seatId: 'Seat_Lounge_01', x: 0, z: -1 });
    store.dispatch({ type: 'ARRIVED' });
    store.dispatch({ type: 'SEAT_GRANTED', seatId: 'Seat_Lounge_01' });
    expect(useLocomotionStore.getState().mode).toBe('SITTING');

    tick(0.1);
    expect(cam().x).toBeCloseTo(0, 5);
    expect(cam().z).toBeCloseTo(0, 5);

    now = 0;
    pointerDown(100, 100);
    pointerMove(140, 100);
    pointerUp(140, 100);
    tick(0.1);
    expect(mockThree.camera.quaternion.equals(new THREE.Quaternion())).toBe(false);
    expect(cam().x).toBeCloseTo(0, 5);
    expect(cam().z).toBeCloseTo(0, 5);
  });

  it('respects initialYaw on spawn so the player faces the gallery entrance instead of the back wall', () => {
    unmount();
    const view = render(
      React.createElement(NonVrControls, { enabled: true, initialYaw: Math.PI })
    );
    unmount = view.unmount;

    tick(0.05);
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(
      mockThree.camera.quaternion
    );
    expect(forward.x).toBeCloseTo(0, 4);
    expect(forward.z).toBeCloseTo(1, 4);
  });

  it('mouse click-to-move still works after pressing and releasing WASD (raycaster isolation)', () => {
    pressKey('KeyW');
    tick(0.1);
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
    });
    tick(0.05);

    // Move camera back slightly so the floor ray hits Nav_Floor beyond 0.4 m.
    cam().set(0, 1.6, 0);
    mockThree.camera.updateMatrixWorld(true);

    now = 100;
    pointerDown(400, 570);
    now = 150;
    pointerUp(400, 570);

    const state = useLocomotionStore.getState();
    expect(state.mode).toBe('AUTO_WALK');
    expect(state.targetYaw).not.toBeNull();
  });

  it('mouse hover over walkable floor displays a forward-facing hover footprint', () => {
    act(() => {
      mockThree.gl.domElement.dispatchEvent(
        new MouseEvent('pointermove', { clientX: 400, clientY: 570 })
      );
    });
    tick(0.05);

    const hover = useLocomotionStore.getState().hoverFloor;
    expect(hover).not.toBeNull();
    // Facing -Z (camera at origin, floor target at negative Z), forward yaw ≈ 0.
    expect(hover!.z).toBeLessThan(0);
    expect(hover!.yaw).toBeCloseTo(0, 2);

    act(() => {
      mockThree.gl.domElement.dispatchEvent(new MouseEvent('pointerleave'));
    });
    expect(useLocomotionStore.getState().hoverFloor).toBeNull();
  });
});

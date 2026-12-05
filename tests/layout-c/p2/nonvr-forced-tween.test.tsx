import React from 'react';
import * as THREE from 'three';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  NonVrControls,
  type ForcedCameraTarget,
} from '@/components/three/NonVrControls';
import { useExhibitionStore } from '@/stores/exhibitionStore';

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

function tickFrame(delta: number): void {
  act(() => {
    mockFrame.cb?.({}, delta);
  });
}

function element(forcedTarget: ForcedCameraTarget | null) {
  return React.createElement(NonVrControls, { enabled: true, forcedTarget });
}

describe('NonVrControls forced camera moves cancel a running tween', () => {
  let unmount: () => void = () => {};

  beforeEach(() => {
    mockThree.camera.position.set(0, 1.6, 0);
    mockThree.camera.quaternion.identity();
    mockFrame.cb = null;
    useExhibitionStore.setState({ activeModal: 'none', cameraReturnPose: null });
  });

  afterEach(() => {
    unmount();
  });

  it('an instant forced move wins over a tween that is still running', () => {
    const view = render(element(null));
    unmount = view.unmount;

    view.rerender(
      element({ position: [1, 1.18, 0], token: 1 })
    );
    tickFrame(0.1);

    view.rerender(
      element({ position: [5, 1.6, 5], instant: true, token: 2 })
    );
    tickFrame(0.1);

    expect(mockThree.camera.position.toArray()).toEqual([5, 1.6, 5]);
  });

  it('closing a modal restores the return pose even while a tween is running', () => {
    const view = render(element(null));
    unmount = view.unmount;

    act(() => {
      useExhibitionStore.setState({ activeModal: 'poster' });
    });
    view.rerender(element({ position: [1, 1.18, 0], token: 1 }));
    tickFrame(0.1);

    act(() => {
      useExhibitionStore.setState({
        activeModal: 'none',
        cameraReturnPose: { position: [-2, 1.6, -3], yaw: 0.5, pitch: 0 },
      });
    });
    tickFrame(0.1);

    expect(mockThree.camera.position.toArray()).toEqual([-2, 1.6, -3]);
  });
});

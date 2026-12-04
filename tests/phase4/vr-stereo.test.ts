import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import * as THREE from 'three';

const stereoRenderMock = vi.fn();
const stereoSetSizeMock = vi.fn();
const stereoSetEyeSeparationMock = vi.fn();

vi.mock('three/examples/jsm/effects/StereoEffect.js', () => ({
  StereoEffect: function MockStereoEffect() {
    return {
      render: (...args: unknown[]) => stereoRenderMock(...args),
      setSize: (...args: unknown[]) => stereoSetSizeMock(...args),
      setEyeSeparation: (...args: unknown[]) =>
        stereoSetEyeSeparationMock(...args),
    };
  },
}));

type FrameCb = (
  state: { gl: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; size: { width: number; height: number } },
  delta: number
) => void;

const registeredFrames: Array<{ cb: FrameCb; priority: number }> = [];

const mockGl = {
  setScissorTest: vi.fn(),
  setViewport: vi.fn(),
  setSize: vi.fn(),
  getSize: vi.fn((target: THREE.Vector2) => target.set(800, 400)),
  domElement: document.createElement('canvas'),
} as unknown as THREE.WebGLRenderer;

const mockScene = new THREE.Scene();
const mockCamera = new THREE.PerspectiveCamera(70, 2, 0.1, 250);
const mockSize = { width: 800, height: 400 };

vi.mock('@react-three/fiber', () => ({
  useThree: () => ({
    gl: mockGl,
    scene: mockScene,
    camera: mockCamera,
    size: mockSize,
  }),
  useFrame: (cb: FrameCb, priority = 0) => {
    React.useEffect(() => {
      const entry = { cb, priority };
      registeredFrames.push(entry);
      return () => {
        const idx = registeredFrames.indexOf(entry);
        if (idx >= 0) {
          registeredFrames.splice(idx, 1);
        }
      };
    }, [cb, priority]);
  },
}));

import * as sensors from '@/lib/vr/sensors';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import { useVrStore } from '@/stores/vrStore';
import {
  TELEPORT_FADE_DURATION_SEC,
  VrStereoRenderer,
  computeTeleportFadeAlpha,
} from '@/components/three/VrStereoRenderer';

describe('Phase 4 — VrStereoRenderer & Comfort Fade', () => {
  beforeEach(() => {
    registeredFrames.length = 0;
    stereoRenderMock.mockClear();
    stereoSetSizeMock.mockClear();
    stereoSetEyeSeparationMock.mockClear();
    (mockGl.setScissorTest as ReturnType<typeof vi.fn>).mockClear();
    (mockGl.setViewport as ReturnType<typeof vi.fn>).mockClear();
    mockCamera.position.set(0, 1.6, 4);
    mockCamera.quaternion.identity();
    useVrStore.getState().reset();
    useExhibitionStore.getState().setBooths([]);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  describe('computeTeleportFadeAlpha', () => {
    it('ramps 0 -> 1 at 0.1s midpoint and back 1 -> 0 at 0.2s', () => {
      expect(TELEPORT_FADE_DURATION_SEC).toBe(0.2);
      expect(computeTeleportFadeAlpha(0, 0.2)).toBeCloseTo(0, 5);
      expect(computeTeleportFadeAlpha(0.05, 0.2)).toBeCloseTo(0.5, 5);
      expect(computeTeleportFadeAlpha(0.1, 0.2)).toBeCloseTo(1, 5);
      expect(computeTeleportFadeAlpha(0.15, 0.2)).toBeCloseTo(0.5, 5);
      expect(computeTeleportFadeAlpha(0.2, 0.2)).toBeCloseTo(0, 5);
      expect(computeTeleportFadeAlpha(-0.1, 0.2)).toBe(0);
      expect(computeTeleportFadeAlpha(0.5, 0.2)).toBe(0);
    });
  });

  describe('VrStereoRenderer lifecycle, cleanup, Wake Lock & teleport', () => {
    it('does not register priority-1 useFrame when active is false', () => {
      render(React.createElement(VrStereoRenderer, { active: false }));
      expect(registeredFrames).toHaveLength(0);
    });

    it('registers priority-1 StereoEffect render pass when active and resets scissor/viewport + releases Wake Lock on exit', async () => {
      const releaseMock = vi.fn().mockResolvedValue(undefined);
      const fakeSentinel = {
        released: false,
        release: releaseMock,
      } as unknown as WakeLockSentinel;
      const acquireSpy = vi
        .spyOn(sensors, 'acquireScreenWakeLock')
        .mockResolvedValue(fakeSentinel);
      vi.spyOn(sensors, 'exitAppFullscreen').mockResolvedValue(undefined);

      const { rerender } = render(
        React.createElement(VrStereoRenderer, { active: true })
      );

      await act(async () => {
        await Promise.resolve();
      });

      expect(acquireSpy).toHaveBeenCalledTimes(1);
      expect(stereoSetSizeMock).toHaveBeenCalledWith(800, 400);
      expect(registeredFrames).toHaveLength(2);
      const posePass = registeredFrames.find((f) => f.priority === -1);
      const renderPass = registeredFrames.find((f) => f.priority === 1);
      expect(posePass).toBeDefined();
      expect(renderPass).toBeDefined();

      // Step a stereo frame (pose pass at -1, then stereo render pass at 1)
      posePass!.cb(
        { gl: mockGl, scene: mockScene, camera: mockCamera, size: mockSize },
        0.016
      );
      renderPass!.cb(
        { gl: mockGl, scene: mockScene, camera: mockCamera, size: mockSize },
        0.016
      );
      expect(stereoRenderMock).toHaveBeenCalledWith(mockScene, mockCamera);

      // Exit VR mode -> must reset scissor test, restore full viewport, and release Wake Lock
      rerender(React.createElement(VrStereoRenderer, { active: false }));

      expect(registeredFrames).toHaveLength(0);
      expect(mockGl.setScissorTest).toHaveBeenCalledWith(false);
      expect(mockGl.setViewport).toHaveBeenCalledWith(0, 0, 800, 400);
      expect(releaseMock).toHaveBeenCalledTimes(1);
    });

    it('re-acquires Wake Lock on visibilitychange back to visible while VR is active', async () => {
      const firstSentinel = {
        released: false,
        release: vi.fn().mockImplementation(async () => {
          (firstSentinel as { released: boolean }).released = true;
        }),
      } as unknown as WakeLockSentinel;
      const secondSentinel = {
        released: false,
        release: vi.fn().mockResolvedValue(undefined),
      } as unknown as WakeLockSentinel;

      const acquireSpy = vi
        .spyOn(sensors, 'acquireScreenWakeLock')
        .mockResolvedValueOnce(firstSentinel)
        .mockResolvedValueOnce(secondSentinel);
      vi.spyOn(sensors, 'exitAppFullscreen').mockResolvedValue(undefined);

      const { unmount } = render(
        React.createElement(VrStereoRenderer, { active: true })
      );

      await act(async () => {
        await Promise.resolve();
      });
      expect(acquireSpy).toHaveBeenCalledTimes(1);

      // Simulate tab minimized
      Object.defineProperty(document, 'visibilityState', {
        value: 'hidden',
        configurable: true,
      });
      document.dispatchEvent(new Event('visibilitychange'));
      expect(firstSentinel.release).toHaveBeenCalledTimes(1);

      // Simulate tab returning visible
      Object.defineProperty(document, 'visibilityState', {
        value: 'visible',
        configurable: true,
      });
      document.dispatchEvent(new Event('visibilitychange'));

      await act(async () => {
        await Promise.resolve();
      });
      expect(acquireSpy).toHaveBeenCalledTimes(2);

      unmount();
      expect(secondSentinel.release).toHaveBeenCalledTimes(1);
    });

    it('moves camera at 0.1s midpoint of 0.2s comfort fade when requestVrTeleport is triggered', async () => {
      vi.spyOn(sensors, 'acquireScreenWakeLock').mockResolvedValue(null);
      vi.spyOn(sensors, 'exitAppFullscreen').mockResolvedValue(undefined);

      render(React.createElement(VrStereoRenderer, { active: true }));
      const posePass = registeredFrames.find((f) => f.priority === -1);
      expect(posePass).toBeDefined();

      useVrStore.getState().requestVrTeleport([0, 1.6, -9]);

      // Frame 1: 0.05s (fading to black, not teleported yet)
      posePass!.cb(
        { gl: mockGl, scene: mockScene, camera: mockCamera, size: mockSize },
        0.05
      );
      expect(mockCamera.position.z).toBeCloseTo(4, 5);

      // Frame 2: +0.06s -> elapsed 0.11s (past 0.1s peak darkness -> teleported!)
      posePass!.cb(
        { gl: mockGl, scene: mockScene, camera: mockCamera, size: mockSize },
        0.06
      );
      expect(mockCamera.position.x).toBeCloseTo(0, 5);
      expect(mockCamera.position.y).toBeCloseTo(1.6, 5);
      expect(mockCamera.position.z).toBeCloseTo(-9, 5);
    });
  });
});

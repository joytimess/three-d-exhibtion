import React from 'react';
import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  RemoteAvatarsLayer,
  getAvatarPostureOffsets,
  stepAvatarTransform,
} from '@/components/three/LowPolyAvatar';
import { useMultiplayerStore } from '@/stores/multiplayerStore';

vi.mock('@react-three/fiber', () => ({
  useFrame: vi.fn(),
}));

vi.mock('@react-three/drei', () => ({
  Text: ({
    children,
    ...props
  }: {
    children?: React.ReactNode;
    [key: string]: unknown;
  }) => React.createElement('div', { 'data-testid': 'avatar-nameplate', ...props }, children),
}));

describe('Task 3: Low-Poly Avatars, Lerp Smoothing, Posture & Proximity Culling', () => {
  beforeEach(() => {
    useMultiplayerStore.getState().reset();
  });

  afterEach(() => {
    useMultiplayerStore.getState().reset();
  });

  describe('stepAvatarTransform', () => {
    it('moves smoothly toward target without overshoot at 60fps delta and clamped large delta', () => {
      const start = { x: 0, y: 1.6, z: 0, yaw: 0 };
      const target = { x: 10, y: 1.6, z: -10, yaw: 1.0 };

      const stepSmall = stepAvatarTransform(start, target, 0.016);
      expect(stepSmall.x).toBeGreaterThan(0);
      expect(stepSmall.x).toBeLessThan(10);
      expect(stepSmall.z).toBeLessThan(0);
      expect(stepSmall.z).toBeGreaterThan(-10);
      expect(stepSmall.yaw).toBeGreaterThan(0);
      expect(stepSmall.yaw).toBeLessThan(1.0);

      // Large delta (e.g. backgrounded tab 0.5s) is clamped to <= 0.1s and never overshoots
      const stepHuge = stepAvatarTransform(start, target, 0.5);
      const stepClamped = stepAvatarTransform(start, target, 0.1);
      expect(stepHuge.x).toBeCloseTo(stepClamped.x, 6);
      expect(stepHuge.x).toBeLessThan(10);
      expect(stepHuge.z).toBeGreaterThan(-10);
    });

    it('interpolates yaw along the shortest angular arc across the +/- PI wrap boundary', () => {
      const start = { x: 0, y: 1.6, z: 0, yaw: Math.PI - 0.1 };
      const target = { x: 0, y: 1.6, z: 0, yaw: -Math.PI + 0.1 };

      const next = stepAvatarTransform(start, target, 0.05);
      // Shortest arc goes in the +direction (increasing beyond PI - 0.1), not backwards toward 0
      expect(next.yaw).toBeGreaterThan(start.yaw);
      expect(next.yaw).toBeLessThan(Math.PI + 0.1);
    });
  });

  describe('getAvatarPostureOffsets', () => {
    it('returns lowered bodyY and bent knees when sitting', () => {
      const sitting = getAvatarPostureOffsets('sitting', 0);
      expect(sitting.bodyY).toBeLessThan(0);
      expect(sitting.seatedKneeBendRad).toBeGreaterThan(0);
      expect(sitting.legSwingRad).toBe(0);
    });

    it('produces sinusoidal leg swing when walking and zero swing when idle', () => {
      const idle = getAvatarPostureOffsets('idle', 1.25);
      expect(idle.legSwingRad).toBe(0);
      expect(idle.seatedKneeBendRad).toBe(0);
      expect(idle.bodyY).toBe(0);

      const walkA = getAvatarPostureOffsets('walking', 0.2);
      const walkB = getAvatarPostureOffsets('walking', 0.6);
      expect(walkA.seatedKneeBendRad).toBe(0);
      expect(Math.abs(walkA.legSwingRad)).toBeGreaterThan(0);
      expect(walkA.legSwingRad).not.toBeCloseTo(walkB.legSwingRad, 2);
    });
  });

  describe('RemoteAvatarsLayer proximity culling (d <= 2)', () => {
    it('renders only remote avatars within d <= 2 segments of cameraSegment', () => {
      const consoleErrorSpy = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      const store = useMultiplayerStore.getState();
      // Near avatar in segment 0 (d = 0)
      store.upsertRemotePose({
        id: 'near-0',
        nickname: 'DekatZero',
        avatarPreset: 'cyan',
        x: 0,
        y: 1.6,
        z: -4,
        yaw: 0,
        state: 'idle',
        sentAt: 1000,
      });
      // Boundary avatar in segment 2 (d = 2 -> rendered)
      store.upsertRemotePose({
        id: 'edge-2',
        nickname: 'BatasDua',
        avatarPreset: 'amber',
        x: 1,
        y: 1.6,
        z: -25,
        yaw: 0,
        state: 'walking',
        sentAt: 1000,
      });
      // Far avatar in segment 3 (d = 3 -> culled)
      store.upsertRemotePose({
        id: 'far-3',
        nickname: 'JauhTiga',
        avatarPreset: 'emerald',
        x: -1,
        y: 1.6,
        z: -37,
        yaw: 0,
        state: 'sitting',
        sentAt: 1000,
      });

      const { container } = render(
        React.createElement(RemoteAvatarsLayer, {
          cameraSegment: 0,
          segmentCount: 5,
        })
      );

      expect(container.querySelector('[name="Avatar_near-0"]')).not.toBeNull();
      expect(container.querySelector('[name="Avatar_edge-2"]')).not.toBeNull();
      expect(container.querySelector('[name="Avatar_far-3"]')).toBeNull();

      consoleErrorSpy.mockRestore();
    });
  });
});

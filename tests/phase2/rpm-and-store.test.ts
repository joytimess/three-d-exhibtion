import { beforeEach, describe, expect, it } from 'vitest';
import {
  MAX_FRAME_DELTA,
  clampFrameDelta,
  computeClipTimeScale,
  computeRotationStep,
  rpmToRadPerSec,
} from '@/lib/three/rpm';
import { useExhibitionStore, type CameraPose } from '@/stores/exhibitionStore';
import type { BoothWithCategory } from '@/types/database';

const SAMPLE_BOOTH: BoothWithCategory = {
  id: 'booth-1',
  owner_id: 'user-1',
  title: 'Zoetrope Klasik',
  description: 'Alat animasi silinder berputar',
  category_id: 'cat-2',
  category: { id: 'cat-2', slug: 'zoetrope', name: 'Zoetrope' },
  model_url: 'https://example.com/zoetrope.glb',
  poster_url: 'https://example.com/zoetrope.webp',
  interaction_type: 'axis_spin',
  spin_axis: 'y',
  default_rpm: 30,
  max_rpm: 120,
  status: 'published',
  slot_index: 0,
  created_at: '2026-12-04T00:00:00Z',
  updated_at: '2026-12-04T00:00:00Z',
};

describe('Task 3: RPM Engine & Exhibition Store', () => {
  describe('RPM Math (src/lib/three/rpm.ts)', () => {
    it('clamps negative, NaN, and oversized frame deltas to [0, MAX_FRAME_DELTA]', () => {
      expect(MAX_FRAME_DELTA).toBe(0.1);
      expect(clampFrameDelta(-0.5)).toBe(0);
      expect(clampFrameDelta(Number.NaN)).toBe(0);
      expect(clampFrameDelta(0.016)).toBeCloseTo(0.016, 6);
      expect(clampFrameDelta(0.5)).toBe(0.1);
    });

    it('converts RPM to radians per second accurately', () => {
      expect(rpmToRadPerSec(60)).toBeCloseTo(2 * Math.PI, 6);
      expect(rpmToRadPerSec(0)).toBe(0);
      expect(rpmToRadPerSec(-15)).toBe(0);
    });

    it('keeps total rotation consistent (< 0.1% deviation) between 60Hz and 120Hz', () => {
      let angle60 = 0;
      for (let i = 0; i < 60; i++) {
        angle60 += computeRotationStep(30, 1 / 60, true);
      }

      let angle120 = 0;
      for (let i = 0; i < 120; i++) {
        angle120 += computeRotationStep(30, 1 / 120, true);
      }

      const expected = Math.PI; // 30 RPM = 0.5 rev/sec = PI rad/sec
      expect(angle60).toBeCloseTo(expected, 5);
      expect(angle120).toBeCloseTo(expected, 5);
      const relativeDiff = Math.abs(angle60 - angle120) / expected;
      expect(relativeDiff).toBeLessThan(0.001);
    });

    it('stops rotation when paused or RPM is 0', () => {
      expect(computeRotationStep(60, 0.016, false)).toBe(0);
      expect(computeRotationStep(0, 0.016, true)).toBe(0);
    });

    it('computes animation clip timeScale from rpm and defaultRpm', () => {
      expect(computeClipTimeScale(60, 30, true)).toBe(2);
      expect(computeClipTimeScale(0, 30, true)).toBe(0);
      expect(computeClipTimeScale(60, 30, false)).toBe(0);
      expect(computeClipTimeScale(60, 0, true)).toBe(1);
    });
  });

  describe('useExhibitionStore', () => {
    beforeEach(() => {
      useExhibitionStore.setState({
        booths: [],
        segmentCount: 1,
        cameraSegment: 0,
        activeModal: 'none',
        selectedBoothId: null,
        inspectRpm: 0,
        isPlaying: false,
        cameraReturnPose: null,
      });
    });

    it('updates segmentCount and cameraSegment based on booths and cameraZ', () => {
      const fiveBooths = Array.from({ length: 5 }, (_, idx) => ({
        ...SAMPLE_BOOTH,
        id: `booth-${idx}`,
        slot_index: idx,
      }));

      useExhibitionStore.getState().setBooths(fiveBooths);
      expect(useExhibitionStore.getState().segmentCount).toBe(2);

      useExhibitionStore.getState().updateCameraZ(-14);
      expect(useExhibitionStore.getState().cameraSegment).toBe(1);

      useExhibitionStore.getState().updateCameraZ(3);
      expect(useExhibitionStore.getState().cameraSegment).toBe(0);
    });

    it('opens 3D inspection with booth default_rpm and preserves cameraReturnPose on close', () => {
      useExhibitionStore.getState().setBooths([SAMPLE_BOOTH]);
      const pose: CameraPose = {
        position: [1.5, 1.6, -3],
        yaw: 0.4,
        pitch: -0.1,
      };

      useExhibitionStore.getState().openInspect3D(SAMPLE_BOOTH.id, pose);
      let state = useExhibitionStore.getState();
      expect(state.activeModal).toBe('inspect3d');
      expect(state.selectedBoothId).toBe(SAMPLE_BOOTH.id);
      expect(state.cameraReturnPose).toEqual(pose);
      expect(state.inspectRpm).toBe(30);
      expect(state.isPlaying).toBe(true);

      useExhibitionStore.getState().setInspectRpm(0);
      expect(useExhibitionStore.getState().inspectRpm).toBe(0);

      useExhibitionStore.getState().togglePlaying();
      expect(useExhibitionStore.getState().isPlaying).toBe(false);

      useExhibitionStore.getState().closeInspection();
      state = useExhibitionStore.getState();
      expect(state.activeModal).toBe('none');
      expect(state.selectedBoothId).toBeNull();
      expect(state.cameraReturnPose).toEqual(pose);
    });

    it('opens poster inspection and stores cameraReturnPose', () => {
      useExhibitionStore.getState().setBooths([SAMPLE_BOOTH]);
      const pose: CameraPose = {
        position: [0, 1.6, -2],
        yaw: -0.5,
        pitch: 0,
      };

      useExhibitionStore.getState().openPoster(SAMPLE_BOOTH.id, pose);
      const state = useExhibitionStore.getState();
      expect(state.activeModal).toBe('poster');
      expect(state.selectedBoothId).toBe(SAMPLE_BOOTH.id);
      expect(state.cameraReturnPose).toEqual(pose);
    });
  });
});

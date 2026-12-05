import { describe, it, expect } from 'vitest';
import {
  MODE_LOCK_PROGRESS,
  ZOOM_SCALE_MAX,
  ZOOM_SCALE_MIN,
  zoomLayerStyle,
  type OnboardingStage,
} from '@/lib/onboarding/stages';

const STAGES: OnboardingStage[] = [0, 1, 2, 3];

describe('R1 zoom-in layer style', () => {
  it('shows only stage 00 at the start, fully opaque at scale 1', () => {
    expect(zoomLayerStyle(0, 0)).toEqual({ opacity: 1, scale: 1 });
    for (const s of [1, 2, 3] as const) {
      expect(zoomLayerStyle(s, 0).opacity).toBe(0);
    }
  });

  it('enters a layer from small (zoom in) and leaves it large (zoom past viewer)', () => {
    const entering = zoomLayerStyle(1, 0.22);
    expect(entering.opacity).toBeGreaterThan(0);
    expect(entering.opacity).toBeLessThan(1);
    expect(entering.scale).toBeGreaterThanOrEqual(ZOOM_SCALE_MIN);
    expect(entering.scale).toBeLessThan(1);

    expect(zoomLayerStyle(1, 0.35)).toEqual({ opacity: 1, scale: 1 });

    const leaving = zoomLayerStyle(1, 0.5);
    expect(leaving.opacity).toBeGreaterThan(0);
    expect(leaving.opacity).toBeLessThan(1);
    expect(leaving.scale).toBeGreaterThan(1);
    expect(leaving.scale).toBeLessThanOrEqual(ZOOM_SCALE_MAX);
  });

  it('keeps stage 02 fully visible up to the mode lock edge', () => {
    expect(zoomLayerStyle(2, MODE_LOCK_PROGRESS - 0.001)).toEqual({ opacity: 1, scale: 1 });
  });

  it('keeps stage 03 visible through the end', () => {
    expect(zoomLayerStyle(3, 1)).toEqual({ opacity: 1, scale: 1 });
  });

  it('is finite, within [0,1] opacity and scale bounds for every stage across all progress', () => {
    for (const s of STAGES) {
      for (let i = 0; i <= 200; i += 1) {
        const { opacity, scale } = zoomLayerStyle(s, i / 200);
        expect(opacity).toBeGreaterThanOrEqual(0);
        expect(opacity).toBeLessThanOrEqual(1);
        expect(scale).toBeGreaterThanOrEqual(ZOOM_SCALE_MIN);
        expect(scale).toBeLessThanOrEqual(ZOOM_SCALE_MAX);
      }
    }
  });

  it('never shows an empty view once stage 01 has settled (crossfades overlap)', () => {
    for (let i = 60; i <= 200; i += 1) {
      const p = i / 200;
      const best = Math.max(...STAGES.map((s) => zoomLayerStyle(s, p).opacity));
      expect(best).toBeGreaterThan(0.4);
    }
  });

  it('does not leak stage 03 while stage 02 is held at the mode lock', () => {
    expect(zoomLayerStyle(3, MODE_LOCK_PROGRESS - 0.001).opacity).toBe(0);
  });

  it('treats NaN progress as 0', () => {
    expect(zoomLayerStyle(0, Number.NaN)).toEqual({ opacity: 1, scale: 1 });
  });
});

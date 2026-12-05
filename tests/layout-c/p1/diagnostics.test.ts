import { describe, expect, it } from 'vitest';
import { createFpsMeter, isDiagEnabled } from '@/lib/three/diagnostics';

describe('isDiagEnabled', () => {
  it('is true only for diag=1', () => {
    expect(isDiagEnabled('?diag=1')).toBe(true);
    expect(isDiagEnabled('?diag=0')).toBe(false);
    expect(isDiagEnabled('')).toBe(false);
    expect(isDiagEnabled('?x=diag=1')).toBe(false);
  });
});

describe('createFpsMeter', () => {
  it('averages the last window of frame deltas', () => {
    const meter = createFpsMeter(4);
    let fps = 0;
    for (let i = 0; i < 4; i++) fps = meter.push(1 / 60);
    expect(fps).toBeCloseTo(60, 6);
  });

  it('ignores zero, negative and non-finite deltas', () => {
    const meter = createFpsMeter(4);
    for (let i = 0; i < 4; i++) meter.push(1 / 60);
    expect(meter.push(0)).toBeCloseTo(60, 6);
    expect(meter.push(Number.NaN)).toBeCloseTo(60, 6);
    expect(meter.push(-1)).toBeCloseTo(60, 6);
  });

  it('drops samples that leave the window', () => {
    const meter = createFpsMeter(2);
    meter.push(1 / 30);
    expect(meter.push(1 / 30)).toBeCloseTo(30, 6);
    expect(meter.push(1 / 60)).toBeCloseTo(40, 6);
    expect(meter.push(1 / 60)).toBeCloseTo(60, 6);
  });

  it('defaults to a 60-sample window', () => {
    const meter = createFpsMeter();
    let fps = 0;
    for (let i = 0; i < 60; i++) fps = meter.push(1 / 60);
    expect(fps).toBeCloseTo(60, 6);
  });
});

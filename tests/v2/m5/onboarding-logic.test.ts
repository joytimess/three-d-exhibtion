import { describe, it, expect, vi } from 'vitest';
import {
  clearOnboarding,
  hasCompletedOnboarding,
  markOnboardingCompleted,
  ONBOARDING_COMPLETED,
  ONBOARDING_STORAGE_KEY,
  shouldShowOnboarding,
} from '@/lib/onboarding/storage';
import {
  cameraZForProgress,
  clampProgress,
  curtainOpenAmount,
  getStage,
  stageCardOpacity,
} from '@/lib/onboarding/stages';

describe('M5.1 Onboarding persistence and scroll stage math', () => {
  it('storage helpers swallow SecurityError (Review Focus #1)', () => {
    const throwing = {
      getItem: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    } as unknown as Storage;

    expect(hasCompletedOnboarding(throwing)).toBe(false);
    expect(() => markOnboardingCompleted(throwing)).not.toThrow();
    expect(() => clearOnboarding(throwing)).not.toThrow();
  });

  it('writes and reads exact exhibition_onboarding_v1 = completed value', () => {
    const store = new Map<string, string>();
    const mem = {
      getItem: vi.fn((k: string) => store.get(k) ?? null),
      setItem: vi.fn((k: string, v: string) => {
        store.set(k, v);
      }),
      removeItem: vi.fn((k: string) => {
        store.delete(k);
      }),
    } as unknown as Storage;

    expect(ONBOARDING_STORAGE_KEY).toBe('exhibition_onboarding_v1');
    expect(ONBOARDING_COMPLETED).toBe('completed');
    expect(hasCompletedOnboarding(mem)).toBe(false);

    markOnboardingCompleted(mem);
    expect(mem.setItem).toHaveBeenCalledWith('exhibition_onboarding_v1', 'completed');
    expect(hasCompletedOnboarding(mem)).toBe(true);

    clearOnboarding(mem);
    expect(hasCompletedOnboarding(mem)).toBe(false);
  });

  it.each([
    ['/', '', false, true],
    ['/', '', true, false],
    ['/exhibition', '?booth=a', false, false],
    ['/exhibition', '', false, false],
    ['/login', '', false, false],
    ['/dashboard', '', false, false],
    ['/dashboard/upload', '', false, false],
  ])('shouldShowOnboarding(%s%s, completed=%s) = %s', (pathname, search, completed, expected) => {
    expect(shouldShowOnboarding(pathname, search, completed)).toBe(expected);
  });

  it.each([
    [0, 0],
    [0.2399, 0],
    [0.24, 1],
    [0.5, 2],
    [0.7599, 2],
    [0.76, 3],
    [1, 3],
    [Number.NaN, 0],
  ])('getStage(%f) = %i', (progress, expected) => {
    expect(getStage(progress)).toBe(expected);
  });

  it('locks before stage 03 while selectedMode is null (Review Focus #4)', () => {
    expect(clampProgress(1, null)).toBeLessThan(0.76);
    expect(getStage(clampProgress(0.99, null))).toBe(2);
    expect(clampProgress(1, 'vr')).toBe(1);
    expect(clampProgress(1, 'non-vr')).toBe(1);
    expect(clampProgress(-0.5, null)).toBe(0);
  });

  it('curtain opens smoothly from 0 to 1 over [0, 0.24] and camera Z decreases monotonically', () => {
    expect(curtainOpenAmount(0)).toBe(0);
    expect(curtainOpenAmount(0.12)).toBeGreaterThan(0);
    expect(curtainOpenAmount(0.12)).toBeLessThan(1);
    expect(curtainOpenAmount(0.24)).toBe(1);
    expect(curtainOpenAmount(0.8)).toBe(1);

    const samples = [0, 0.2, 0.4, 0.6, 0.8, 1].map((p) => cameraZForProgress(p));
    expect(samples[0]).toBe(6);
    expect(samples[samples.length - 1]).toBe(-14);
    for (let i = 1; i < samples.length; i += 1) {
      expect(samples[i]).toBeLessThan(samples[i - 1]);
    }
  });

  it('computes stageCardOpacity inside and outside band', () => {
    expect(stageCardOpacity(0, 0.1)).toBe(1);
    expect(stageCardOpacity(1, 0.35)).toBe(1);
    expect(stageCardOpacity(2, 0.62)).toBe(1);
    expect(stageCardOpacity(3, 0.9)).toBe(1);
    expect(stageCardOpacity(0, 0.5)).toBe(0);
  });
});

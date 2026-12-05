import { describe, expect, it } from 'vitest';
import {
  type CollisionProbe,
  createStuckTracker,
  isTapGesture,
  isTypingTarget,
  keyboardAxes,
  moveVectorFromAxes,
  resolveCollisionMove,
  stepToward,
  updateStuckTracker,
} from '@/lib/three/locomotion';

describe('locomotion helpers', () => {
  it('tap gesture', () => {
    expect(isTapGesture(199, 7, 0)).toBe(true);
    expect(isTapGesture(200, 0, 0)).toBe(false);
    expect(isTapGesture(100, 6, 6)).toBe(false); // hypot 8.49
  });

  it('typing targets', () => {
    expect(isTypingTarget(document.createElement('input'))).toBe(true);
    expect(isTypingTarget(document.createElement('textarea'))).toBe(true);
    expect(isTypingTarget(document.createElement('select'))).toBe(true);
    const div = document.createElement('div');
    div.setAttribute('contenteditable', 'true');
    expect(isTypingTarget(div)).toBe(true);
    expect(isTypingTarget(document.createElement('canvas'))).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });

  it('keyboard axes cancel opposite keys', () => {
    expect(keyboardAxes(new Set(['KeyW', 'KeyS']))).toEqual({
      forward: 0,
      strafe: 0,
    });
    expect(keyboardAxes(new Set(['ArrowUp', 'KeyD']))).toEqual({
      forward: 1,
      strafe: 1,
    });
  });

  it('move vector relative to yaw, normalized diagonal', () => {
    const v = moveVectorFromAxes(1, 0, 0);
    expect(v.x).toBeCloseTo(0);
    expect(v.z).toBeCloseTo(-1);
    const d = moveVectorFromAxes(1, 1, 0);
    expect(Math.hypot(d.x, d.z)).toBeCloseTo(1);
    const y = moveVectorFromAxes(1, 0, Math.PI / 2);
    expect(y.x).toBeCloseTo(-1);
    expect(y.z).toBeCloseTo(0);
  });

  it('stepToward moves at constant speed and snaps on arrival', () => {
    expect(stepToward(0, 0, 10, 0, 2.8, 0.5)).toEqual({
      x: 1.4,
      z: 0,
      arrived: false,
    });
    expect(stepToward(0, 0, 0.03, 0, 2.8, 0.5)).toEqual({
      x: 0.03,
      z: 0,
      arrived: true,
    });
  });

  it('collision: full move, axis slide, full block', () => {
    const free: CollisionProbe = () => false;
    expect(resolveCollisionMove(0, 0, 0.1, 0.1, free)).toEqual({
      dx: 0.1,
      dz: 0.1,
    });
    // Blocks any direction with a large x component: diagonal and pure-x are
    // blocked, so only the z-axis slide survives.
    const wallOnX: CollisionProbe = (_x, _z, dirX) => Math.abs(dirX) > 0.5;
    expect(resolveCollisionMove(0, 0, 0.1, 0.1, wallOnX)).toEqual({
      dx: 0,
      dz: 0.1,
    });
    expect(resolveCollisionMove(0, 0, 0.1, 0.1, () => true)).toEqual({
      dx: 0,
      dz: 0,
    });
  });

  it('stuck tracker', () => {
    const t = createStuckTracker(0, 0);
    expect(updateStuckTracker(t, 0.01, 0, 0.5)).toBe(false);
    expect(updateStuckTracker(t, 0.02, 0, 0.3)).toBe(true); // 0.8 s, progres 0.02 m
    const u = createStuckTracker(0, 0);
    expect(updateStuckTracker(u, 0.5, 0, 0.8)).toBe(false); // progres cukup → reset anchor
  });
});

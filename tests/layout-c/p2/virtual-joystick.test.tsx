import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  VirtualJoystick,
  joystickVectorFromDrag,
} from '@/components/exhibition/VirtualJoystick';
import { useLocomotionStore } from '@/stores/locomotionStore';

type MatchMedia = (query: string) => MediaQueryList;

function setPointerType(coarse: boolean): void {
  const matchMedia: MatchMedia = (query) =>
    ({
      matches: coarse && query === '(pointer: coarse)',
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList;
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: matchMedia,
  });
}

function pointerAt(
  el: Element,
  type: 'pointerdown' | 'pointermove' | 'pointerup',
  clientX: number,
  clientY: number
): void {
  act(() => {
    el.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX, clientY }));
  });
}

describe('joystickVectorFromDrag (plan-02 Task 8)', () => {
  it('dragging up by the radius is full forward', () => {
    expect(joystickVectorFromDrag(0, -48)).toEqual({ x: 0, y: 1 });
  });

  it('dragging down by the radius is full backward', () => {
    expect(joystickVectorFromDrag(0, 48)).toEqual({ x: 0, y: -1 });
  });

  it('dragging right past the radius is clamped to length 1', () => {
    expect(joystickVectorFromDrag(96, 0)).toEqual({ x: 1, y: 0 });
  });

  it('no drag is centred', () => {
    expect(joystickVectorFromDrag(0, 0)).toEqual({ x: 0, y: 0 });
  });
});

describe('VirtualJoystick (plan-02 Task 8)', () => {
  let originalMatchMedia: unknown;

  beforeEach(() => {
    originalMatchMedia = window.matchMedia;
    useLocomotionStore.getState().reset();
  });

  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
  });

  it('is rendered on a coarse pointer', () => {
    setPointerType(true);
    render(React.createElement(VirtualJoystick));
    expect(screen.getByLabelText('Joystick gerak')).toBeInTheDocument();
  });

  it('is not rendered on a fine pointer', () => {
    setPointerType(false);
    render(React.createElement(VirtualJoystick));
    expect(screen.queryByLabelText('Joystick gerak')).toBeNull();
  });

  it('a drag up pushes the visitor forward, and releasing centres the stick', () => {
    setPointerType(true);
    render(React.createElement(VirtualJoystick));
    const base = screen.getByLabelText('Joystick gerak');

    // jsdom has no PointerEvent, and fireEvent.pointer* drops clientX; a
    // MouseEvent with the same type name carries the coordinates React reads.
    pointerAt(base, 'pointerdown', 100, 200);
    pointerAt(base, 'pointermove', 100, 152);
    expect(useLocomotionStore.getState().joystick.y).toBeCloseTo(1, 5);

    pointerAt(base, 'pointerup', 100, 152);
    expect(useLocomotionStore.getState().joystick).toEqual({ x: 0, y: 0 });
  });
});

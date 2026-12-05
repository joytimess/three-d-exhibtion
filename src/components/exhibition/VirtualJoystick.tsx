'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocomotionStore } from '@/stores/locomotionStore';

export const JOYSTICK_RADIUS_PX = 48;

/**
 * Drag offset to a joystick vector. y is positive for forward (drag up), and
 * the length is clamped to 1 (PRD FR-02, mobile input).
 */
export function joystickVectorFromDrag(
  dxPx: number,
  dyPx: number,
  radiusPx: number = JOYSTICK_RADIUS_PX
): { x: number; y: number } {
  let x = dxPx / radiusPx;
  // Screen y grows downward, so dragging up is forward. `0 - v` avoids -0.
  let y = 0 - dyPx / radiusPx;
  const len = Math.hypot(x, y);
  if (len > 1) {
    x /= len;
    y /= len;
  }
  return { x, y };
}

/**
 * On-screen stick for touch devices (plan-02 Task 8). It writes the store, and
 * NonVrControls reads it each frame. Nothing renders on a fine pointer.
 */
export function VirtualJoystick() {
  const [coarse, setCoarse] = useState(false);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const originRef = useRef<{ x: number; y: number } | null>(null);

  // Detect after mount so the server render matches the first client render.
  useEffect(() => {
    setCoarse(window.matchMedia?.('(pointer: coarse)').matches === true);
  }, []);

  // Never leave the visitor walking after the stick unmounts mid-drag.
  useEffect(() => {
    return () => {
      useLocomotionStore.getState().setJoystick(0, 0);
    };
  }, []);

  if (!coarse) return null;

  const release = () => {
    originRef.current = null;
    setKnob({ x: 0, y: 0 });
    useLocomotionStore.getState().setJoystick(0, 0);
  };

  return (
    <div
      role="group"
      aria-label="Joystick gerak"
      className="fixed bottom-24 left-4 z-40 flex h-24 w-24 touch-none items-center justify-center rounded-full border border-white/30 bg-black/30"
      onPointerDown={(event) => {
        originRef.current = { x: event.clientX, y: event.clientY };
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }}
      onPointerMove={(event) => {
        const origin = originRef.current;
        if (!origin) return;
        const v = joystickVectorFromDrag(
          event.clientX - origin.x,
          event.clientY - origin.y
        );
        setKnob(v);
        useLocomotionStore.getState().setJoystick(v.x, v.y);
      }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <div
        className="h-8 w-8 rounded-full bg-white/70"
        style={{ transform: `translate(${knob.x * 32}px, ${-knob.y * 32}px)` }}
      />
    </div>
  );
}

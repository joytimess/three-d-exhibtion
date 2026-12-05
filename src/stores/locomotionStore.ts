import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import {
  INITIAL_LOCOMOTION,
  type LocomotionEvent,
  type LocomotionState,
  reduceLocomotion,
} from '@/lib/three/locomotionMachine';
import type { SeatNodeId } from '@/lib/three/layoutCContract';
import type { ExperienceMode } from '@/stores/vrStore';

export interface HoverFloorPoint {
  x: number;
  z: number;
  yaw: number;
}

export interface LocomotionStore extends LocomotionState {
  /** Joystick vector in [-1, 1]; y positive = forward. */
  joystick: { x: number; y: number };
  /** Desktop mouse floor hover preview (position + forward-facing yaw). */
  hoverFloor: HoverFloorPoint | null;
  /** Bumped by the HUD/pointer each time the visitor asks for a seat. */
  seatIntent: { seatId: SeatNodeId; token: number } | null;
  /** The event that produced the current mode; seat transitions use it to pick the stand pose. */
  lastEventType: LocomotionEvent['type'] | null;
  dispatch(event: LocomotionEvent): void;
  setJoystick(x: number, y: number): void;
  setHoverFloor(hover: HoverFloorPoint | null): void;
  requestSeatIntent(seatId: SeatNodeId): void;
  reset(): void;
}

export const useLocomotionStore = create<LocomotionStore>((set, get) => ({
  ...INITIAL_LOCOMOTION,
  joystick: { x: 0, y: 0 },
  hoverFloor: null,
  seatIntent: null,
  lastEventType: null,

  dispatch: (event) => {
    const current = get();
    const next = reduceLocomotion(current, event);
    if (next === current) return;
    set({
      mode: next.mode,
      target: next.target,
      targetYaw: next.targetYaw ?? null,
      seatId: next.seatId,
      lastEventType: event.type,
    });
  },

  setJoystick: (x, y) => {
    set({ joystick: { x, y } });
  },

  setHoverFloor: (hover) => {
    const current = get().hoverFloor;
    if (hover === null && current === null) return;
    if (
      hover !== null &&
      current !== null &&
      Math.abs(hover.x - current.x) < 1e-3 &&
      Math.abs(hover.z - current.z) < 1e-3 &&
      Math.abs(hover.yaw - current.yaw) < 1e-3
    ) {
      return;
    }
    set({ hoverFloor: hover });
  },

  requestSeatIntent: (seatId) => {
    set((state) => ({
      seatIntent: {
        seatId,
        token: (state.seatIntent?.token ?? 0) + 1,
      },
    }));
  },

  reset: () => {
    set({
      ...INITIAL_LOCOMOTION,
      joystick: { x: 0, y: 0 },
      hoverFloor: null,
      seatIntent: null,
      lastEventType: null,
    });
  },
}));

/**
 * Drops locomotion back to FREE whenever the experience mode changes (non-VR ↔ VR),
 * so an in-flight walk or seat approach cannot carry over into the other mode.
 * Seat release on a leaving SITTING state is handled by SofaInteraction's subscription.
 */
export function useResetLocomotionOnModeChange(mode: ExperienceMode): void {
  const previousMode = useRef(mode);
  useEffect(() => {
    if (previousMode.current === mode) return;
    previousMode.current = mode;
    useLocomotionStore.getState().reset();
  }, [mode]);
}

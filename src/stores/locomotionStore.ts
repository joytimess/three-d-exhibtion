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

export interface LocomotionStore extends LocomotionState {
  /** Joystick vector in [-1, 1]; y positive = forward. */
  joystick: { x: number; y: number };
  /** Bumped by the HUD/pointer each time the visitor asks for a seat. */
  seatIntent: { seatId: SeatNodeId; token: number } | null;
  /** The event that produced the current mode; seat transitions use it to pick the stand pose. */
  lastEventType: LocomotionEvent['type'] | null;
  dispatch(event: LocomotionEvent): void;
  setJoystick(x: number, y: number): void;
  requestSeatIntent(seatId: SeatNodeId): void;
  reset(): void;
}

export const useLocomotionStore = create<LocomotionStore>((set, get) => ({
  ...INITIAL_LOCOMOTION,
  joystick: { x: 0, y: 0 },
  seatIntent: null,
  lastEventType: null,

  dispatch: (event) => {
    const current = get();
    const next = reduceLocomotion(current, event);
    if (next === current) return;
    set({
      mode: next.mode,
      target: next.target,
      seatId: next.seatId,
      lastEventType: event.type,
    });
  },

  setJoystick: (x, y) => {
    set({ joystick: { x, y } });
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

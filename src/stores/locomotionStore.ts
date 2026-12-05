import { create } from 'zustand';
import {
  INITIAL_LOCOMOTION,
  type LocomotionEvent,
  type LocomotionState,
  reduceLocomotion,
} from '@/lib/three/locomotionMachine';
import type { SeatNodeId } from '@/lib/three/layoutCContract';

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

import type { AvatarState } from '@/lib/multiplayer/protocol';
import { type SeatNodeId, isSeatNodeId } from '@/lib/three/layoutCContract';
import {
  type RemotePlayerRecord,
  useMultiplayerStore,
} from '@/stores/multiplayerStore';

export type SeatRequestOutcome = 'SEAT_GRANTED' | 'SEAT_DENIED';

/**
 * The seat authority. Plan-02 uses a local implementation; plan-03 replaces it
 * with the shared Postgres lock.
 */
export interface SeatPort {
  isOccupiedByOther(seatId: SeatNodeId): boolean;
  request(seatId: SeatNodeId): Promise<SeatRequestOutcome>;
  release(seatId: SeatNodeId): void;
}

export type PresencePublisher = (state: AvatarState, seatId: SeatNodeId | null) => void;

const storePublisher: PresencePublisher = (state, seatId) => {
  useMultiplayerStore.getState().setLocalState(state, seatId);
};

/** Seats that remote visitors report as sitting, restricted to valid seat node ids. */
export function occupiedSeatIdsFromRemotes(
  remotePlayers: Record<string, RemotePlayerRecord>
): Set<SeatNodeId> {
  const occupied = new Set<SeatNodeId>();
  for (const record of Object.values(remotePlayers)) {
    const { state, seatId } = record.pose;
    if (state === 'sitting' && isSeatNodeId(seatId)) {
      occupied.add(seatId);
    }
  }
  return occupied;
}

/**
 * Local seat port. `publish` carries the visitor's presence to the realtime
 * channel when connected, or to the local store otherwise.
 */
export function createLocalSeatPort(
  publish: PresencePublisher = storePublisher
): SeatPort {
  const isOccupiedByOther = (seatId: SeatNodeId): boolean =>
    occupiedSeatIdsFromRemotes(useMultiplayerStore.getState().remotePlayers).has(
      seatId
    );

  return {
    isOccupiedByOther,
    async request(seatId) {
      if (isOccupiedByOther(seatId)) return 'SEAT_DENIED';
      publish('sitting', seatId);
      return 'SEAT_GRANTED';
    },
    release() {
      publish('idle', null);
    },
  };
}

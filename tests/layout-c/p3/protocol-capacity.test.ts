import { beforeEach, describe, expect, it, vi } from 'vitest';

// RiggedAvatar pulls in drei/fiber; only the pure selector is under test here.
vi.mock('@react-three/drei', () => ({
  Text: () => null,
  Billboard: ({ children }: { children?: unknown }) => children ?? null,
  useGLTF: Object.assign(() => ({ scene: null, animations: [] }), {
    preload: () => {},
  }),
}));

import {
  BROADCAST_INTERVAL_MS,
  ROOM_MAX_PLAYERS,
  selectShardRoom,
  type PlayerPosePayload,
} from '@/lib/multiplayer/protocol';
import { selectRenderableRemoteIds } from '@/components/three/RiggedAvatar';
import { useMultiplayerStore } from '@/stores/multiplayerStore';

function remotePose(overrides: Partial<PlayerPosePayload>): PlayerPosePayload {
  return {
    id: 'p-remote',
    nickname: 'Remote',
    avatarPreset: 'cyan',
    x: -16.1,
    y: 0,
    z: -17.92,
    yaw: 0,
    state: 'sitting',
    seatId: null,
    sentAt: 1,
    ...overrides,
  };
}

describe('Plan-03 Task 1: 20-player rooms, 16.7 Hz tick, sanitized seat ids', () => {
  beforeEach(() => {
    useMultiplayerStore.setState(useMultiplayerStore.getInitialState(), true);
  });

  it('capacity is 20 per room and the pose tick runs at about 16.7 Hz', () => {
    expect(ROOM_MAX_PLAYERS).toBe(20);
    const hz = 1000 / BROADCAST_INTERVAL_MS;
    expect(hz).toBeGreaterThanOrEqual(15);
    expect(hz).toBeLessThanOrEqual(20);
  });

  it('shards the 21st visitor into the next room', () => {
    expect(selectShardRoom({ 'exhibition-room-1': 20 })).toBe(
      'exhibition-room-2'
    );
    expect(selectShardRoom({ 'exhibition-room-1': 19 })).toBe(
      'exhibition-room-1'
    );
  });

  it('sanitizes remote seatId: garbage becomes null, a contract seat is kept', () => {
    // Wire payloads are untrusted, so the bad values are forced past the type.
    const garbage = ['Seat_<script>', 'Seat_Lounge_09'];

    garbage.forEach((seatId, index) => {
      const id = `p-garbage-${index}`;
      useMultiplayerStore.getState().upsertRemotePose(
        remotePose({ id, seatId: seatId as unknown as PlayerPosePayload['seatId'] })
      );
      expect(useMultiplayerStore.getState().remotePlayers[id].pose.seatId).toBeNull();
    });

    useMultiplayerStore
      .getState()
      .upsertRemotePose(remotePose({ id: 'p-kept', seatId: 'Seat_Courtyard_06' }));
    expect(
      useMultiplayerStore.getState().remotePlayers['p-kept'].pose.seatId
    ).toBe('Seat_Courtyard_06');
  });

  it('renders every remote player except the local one', () => {
    expect(selectRenderableRemoteIds(['a', 'me', 'b'], 'me')).toEqual(['a', 'b']);
    expect(selectRenderableRemoteIds(['a', 'b'], null)).toEqual(['a', 'b']);
  });
});

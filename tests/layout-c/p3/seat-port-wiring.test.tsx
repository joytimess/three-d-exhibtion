import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SeatUnloadGuard } from '@/components/exhibition/SeatUnloadGuard';
import { chooseSeatPort } from '@/lib/multiplayer/seatLockClient';
import type { SeatPort } from '@/lib/three/seatPort';
import { useLocomotionStore } from '@/stores/locomotionStore';

const env = { url: 'https://x.supabase.co', anonKey: 'k' };

function fakeFetch() {
  return vi.fn((_url: string, _init?: RequestInit) =>
    Promise.resolve(undefined as unknown as Response)
  );
}

describe('chooseSeatPort (plan-03 Task 4)', () => {
  const local: SeatPort = {
    isOccupiedByOther: () => false,
    request: async () => 'SEAT_GRANTED',
    release: () => {},
  };
  const online = { ...local, dispose: () => {} };

  it('uses the local port while offline', () => {
    const makeOnline = vi.fn(() => online);
    const makeLocal = vi.fn(() => local);

    expect(chooseSeatPort({ online: false, makeOnline, makeLocal })).toBe(local);
    expect(makeOnline).not.toHaveBeenCalled();
  });

  it('uses the Supabase port when online', () => {
    const makeOnline = vi.fn(() => online);
    const makeLocal = vi.fn(() => local);

    expect(chooseSeatPort({ online: true, makeOnline, makeLocal })).toBe(online);
    expect(makeLocal).not.toHaveBeenCalled();
  });
});

describe('SeatUnloadGuard (plan-03 Task 4)', () => {
  afterEach(() => {
    cleanup();
    useLocomotionStore.getState().reset();
  });

  it('pagehide while sitting releases the seat', () => {
    const fetchFn = fakeFetch();
    render(
      <SeatUnloadGuard
        env={env}
        getRoomId={() => 'exhibition-room-1'}
        playerId="p-1"
        fetchFn={fetchFn as unknown as typeof fetch}
      />
    );
    useLocomotionStore.setState({ mode: 'SITTING', seatId: 'Seat_Lounge_01' });

    window.dispatchEvent(new Event('pagehide'));

    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0][0]).toBe(
      'https://x.supabase.co/rest/v1/rpc/release_seat'
    );
  });

  it('pagehide while walking free does not touch the seat', () => {
    const fetchFn = fakeFetch();
    render(
      <SeatUnloadGuard
        env={env}
        getRoomId={() => 'exhibition-room-1'}
        playerId="p-1"
        fetchFn={fetchFn as unknown as typeof fetch}
      />
    );
    useLocomotionStore.setState({ mode: 'FREE', seatId: null });

    window.dispatchEvent(new Event('pagehide'));

    expect(fetchFn).not.toHaveBeenCalled();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SEAT_HEARTBEAT_MS,
  createSupabaseSeatPort,
  parseSeatRpcResult,
  releaseSeatOnUnload,
  type SeatRpcClient,
} from '@/lib/multiplayer/seatLockClient';

type RpcResponse = { data: unknown; error: { message: string } | null };
type RpcImpl = (
  fn: 'request_seat' | 'heartbeat_seat' | 'release_seat',
  args: Record<string, string>
) => RpcResponse | Promise<RpcResponse>;

const GRANTED: RpcResponse = { data: { status: 'SEAT_GRANTED' }, error: null };

function makeRpc(impl: RpcImpl) {
  const spy = vi.fn((fn: Parameters<RpcImpl>[0], args: Parameters<RpcImpl>[1]) =>
    Promise.resolve(impl(fn, args))
  );
  const rpc: SeatRpcClient = { rpc: spy };
  return { rpc, spy };
}

/** Fake interval: the test fires the heartbeat by hand, nothing runs on a real clock. */
function makeTimers() {
  let active: (() => void) | null = null;
  const setIntervalSpy = vi.fn((fn: () => void, _ms: number) => {
    active = fn;
    return 1;
  });
  const clearIntervalSpy = vi.fn(() => {
    active = null;
  });
  return {
    setIntervalFn: setIntervalSpy as unknown as typeof setInterval,
    clearIntervalFn: clearIntervalSpy as unknown as typeof clearInterval,
    setIntervalSpy,
    tick: () => active?.(),
    isRunning: () => active !== null,
  };
}

function harness(impl: RpcImpl = () => GRANTED) {
  const timers = makeTimers();
  const { rpc, spy } = makeRpc(impl);
  let room = 'exhibition-room-1';
  const onPresenceSeat = vi.fn();
  const onLockLost = vi.fn();
  const port = createSupabaseSeatPort({
    rpc,
    getRoomId: () => room,
    playerId: 'p-1',
    isOccupiedByOther: () => false,
    onPresenceSeat,
    onLockLost,
    setIntervalFn: timers.setIntervalFn,
    clearIntervalFn: timers.clearIntervalFn,
  });
  return {
    port,
    rpcSpy: spy,
    timers,
    onPresenceSeat,
    onLockLost,
    setRoom: (next: string) => {
      room = next;
    },
  };
}

/** Let queued promise callbacks run. */
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('seat lock client (plan-03 Task 3)', () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    warn.mockRestore();
  });

  it('parses granted, denied and garbage responses', () => {
    expect(
      parseSeatRpcResult({ status: 'SEAT_GRANTED', seatId: 'Seat_Lounge_01' })
    ).toBe('SEAT_GRANTED');
    expect(
      parseSeatRpcResult({ status: 'SEAT_DENIED', seatId: 'Seat_Lounge_01', holderId: 'x' })
    ).toBe('SEAT_DENIED');
    expect(parseSeatRpcResult(null)).toBe('SEAT_DENIED');
    expect(parseSeatRpcResult('SEAT_GRANTED')).toBe('SEAT_DENIED');
    expect(parseSeatRpcResult({})).toBe('SEAT_DENIED');
  });

  it('grant announces presence and starts heartbeat', async () => {
    const h = harness();

    expect(await h.port.request('Seat_Lounge_01')).toBe('SEAT_GRANTED');
    expect(h.rpcSpy).toHaveBeenCalledWith('request_seat', {
      p_room_id: 'exhibition-room-1',
      p_seat_id: 'Seat_Lounge_01',
      p_player_id: 'p-1',
    });
    expect(h.onPresenceSeat).toHaveBeenCalledWith('Seat_Lounge_01');
    expect(h.timers.setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), SEAT_HEARTBEAT_MS);

    h.timers.tick();
    await flush();
    expect(h.rpcSpy).toHaveBeenLastCalledWith('heartbeat_seat', {
      p_room_id: 'exhibition-room-1',
      p_seat_id: 'Seat_Lounge_01',
      p_player_id: 'p-1',
    });
  });

  it('an rpc error is a denial and announces nothing', async () => {
    const h = harness(() => ({ data: null, error: { message: 'boom' } }));

    expect(await h.port.request('Seat_Lounge_01')).toBe('SEAT_DENIED');
    expect(h.onPresenceSeat).not.toHaveBeenCalled();
    expect(h.timers.isRunning()).toBe(false);
  });

  it('falls back to presence-backed grant when seat_locks migration or bench constraint is not applied yet', async () => {
    const h = harness(() => ({
      data: null,
      error: {
        message: 'new row for relation "seat_locks" violates check constraint "seat_locks_seat_id_contract"',
      },
    }));

    expect(await h.port.request('Seat_Bench_01')).toBe('SEAT_GRANTED');
    expect(h.onPresenceSeat).toHaveBeenCalledWith('Seat_Bench_01');
  });

  it('lock lost after a false heartbeat', async () => {
    const h = harness((fn) =>
      fn === 'heartbeat_seat' ? { data: false, error: null } : GRANTED
    );
    await h.port.request('Seat_Lounge_01');

    h.timers.tick();
    await flush();
    expect(h.onLockLost).toHaveBeenCalledTimes(1);
    expect(h.onLockLost).toHaveBeenCalledWith('Seat_Lounge_01');

    const callsAfterLoss = h.rpcSpy.mock.calls.filter(([fn]) => fn === 'heartbeat_seat').length;
    h.timers.tick();
    await flush();
    expect(
      h.rpcSpy.mock.calls.filter(([fn]) => fn === 'heartbeat_seat').length
    ).toBe(callsAfterLoss);
  });

  it('tolerates one heartbeat error, but two in a row lose the lock', async () => {
    const script: RpcResponse[] = [
      { data: null, error: { message: 'timeout' } },
      { data: true, error: null },
      { data: null, error: { message: 'timeout' } },
      { data: null, error: { message: 'timeout' } },
    ];
    let next = 0;
    const h = harness((fn) => {
      if (fn === 'request_seat') return GRANTED;
      if (fn === 'heartbeat_seat') return script[next++];
      return { data: null, error: null };
    });
    await h.port.request('Seat_Lounge_01');

    h.timers.tick();
    await flush();
    expect(h.onLockLost).not.toHaveBeenCalled();

    h.timers.tick();
    await flush();
    h.timers.tick();
    await flush();
    expect(h.onLockLost).not.toHaveBeenCalled();

    h.timers.tick();
    await flush();
    expect(h.onLockLost).toHaveBeenCalledTimes(1);
  });

  it('release stops the heartbeat, clears presence and releases the lock', async () => {
    const h = harness();
    await h.port.request('Seat_Lounge_01');

    h.port.release('Seat_Lounge_01');
    await flush();
    expect(h.onPresenceSeat).toHaveBeenLastCalledWith(null);
    expect(h.rpcSpy).toHaveBeenLastCalledWith('release_seat', {
      p_room_id: 'exhibition-room-1',
      p_player_id: 'p-1',
    });

    const before = h.rpcSpy.mock.calls.length;
    h.timers.tick();
    await flush();
    expect(h.rpcSpy.mock.calls.length).toBe(before);
  });

  it('uses the room id current at request time', async () => {
    const h = harness();
    h.setRoom('exhibition-room-2');

    await h.port.request('Seat_Lounge_01');
    expect(h.rpcSpy).toHaveBeenCalledWith(
      'request_seat',
      expect.objectContaining({ p_room_id: 'exhibition-room-2' })
    );
  });

  it('heartbeat and release keep the room the lock was granted in', async () => {
    const h = harness();
    await h.port.request('Seat_Lounge_01');

    h.setRoom('exhibition-room-2');
    h.timers.tick();
    await flush();
    expect(h.rpcSpy).toHaveBeenLastCalledWith('heartbeat_seat', {
      p_room_id: 'exhibition-room-1',
      p_seat_id: 'Seat_Lounge_01',
      p_player_id: 'p-1',
    });

    h.port.release('Seat_Lounge_01');
    await flush();
    expect(h.rpcSpy).toHaveBeenLastCalledWith('release_seat', {
      p_room_id: 'exhibition-room-1',
      p_player_id: 'p-1',
    });
  });

  it('a grant that arrives after release is given back, not kept', async () => {
    let resolveRequest: (value: RpcResponse) => void = () => {};
    const h = harness((fn) =>
      fn === 'request_seat'
        ? new Promise<RpcResponse>((resolve) => {
            resolveRequest = resolve;
          })
        : { data: null, error: null }
    );

    const pending = h.port.request('Seat_Lounge_01');
    h.port.release('Seat_Lounge_01');
    resolveRequest(GRANTED);

    expect(await pending).toBe('SEAT_DENIED');
    await flush();
    expect(h.rpcSpy).toHaveBeenLastCalledWith('release_seat', {
      p_room_id: 'exhibition-room-1',
      p_player_id: 'p-1',
    });
    expect(h.timers.isRunning()).toBe(false);
    expect(h.onPresenceSeat).not.toHaveBeenCalledWith('Seat_Lounge_01');
  });
});

describe('releaseSeatOnUnload (plan-03 Task 3)', () => {
  const env = { url: 'https://x.supabase.co', anonKey: 'k' };

  it('unload release uses keepalive', () => {
    const fetchSpy = vi.fn(() => Promise.resolve(undefined as unknown as Response));

    releaseSeatOnUnload(env, 'exhibition-room-1', 'p-1', fetchSpy as unknown as typeof fetch);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://x.supabase.co/rest/v1/rpc/release_seat');
    expect(init.method).toBe('POST');
    expect(init.keepalive).toBe(true);
    expect(init.headers).toMatchObject({
      apikey: 'k',
      Authorization: 'Bearer k',
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(init.body as string)).toEqual({
      p_room_id: 'exhibition-room-1',
      p_player_id: 'p-1',
    });
  });

  it('unload release swallows a network failure', async () => {
    const fetchSpy = vi.fn(() => Promise.reject(new Error('offline')));

    expect(() =>
      releaseSeatOnUnload(env, 'exhibition-room-1', 'p-1', fetchSpy as unknown as typeof fetch)
    ).not.toThrow();
    await flush();
  });
});

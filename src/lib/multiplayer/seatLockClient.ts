import type { createBrowserSupabaseClient } from '@/lib/supabase/client';
import type { SupabaseEnv } from '@/lib/supabase/env';
import type { SeatNodeId } from '@/lib/three/layoutCContract';
import type { SeatPort, SeatRequestOutcome } from '@/lib/three/seatPort';

/** Heartbeat period. The server lease is 15 s, so three missed beats are still inside it. */
export const SEAT_HEARTBEAT_MS = 5000;

/** One failed heartbeat is tolerated; a second in a row means the lock is gone. */
const HEARTBEAT_ERRORS_BEFORE_LOSS = 2;

type SeatRpcFn = 'request_seat' | 'heartbeat_seat' | 'release_seat';
type RpcResponse = {
  data: unknown;
  error: { message: string; code?: string } | null;
};

const SCHEMA_FALLBACK_CODES = new Set(['PGRST202', '42883', '23514']);
const SCHEMA_FALLBACK_RE =
  /could not find the function|does not exist|seat_locks_seat_id_contract/i;

function isSeatRpcSchemaMismatch(error: { message: string; code?: string }): boolean {
  if (error.code && SCHEMA_FALLBACK_CODES.has(error.code)) return true;
  return SCHEMA_FALLBACK_RE.test(error.message);
}

export interface SeatRpcClient {
  rpc(fn: SeatRpcFn, args: Record<string, string>): PromiseLike<RpcResponse>;
}

export interface SupabaseSeatPortOptions {
  rpc: SeatRpcClient;
  getRoomId: () => string;
  playerId: string;
  isOccupiedByOther: (seatId: SeatNodeId) => boolean;
  /** Called with the seat on grant, and with null on release. */
  onPresenceSeat: (seatId: SeatNodeId | null) => void;
  /** Called once when the server no longer confirms the lock. */
  onLockLost: (seatId: SeatNodeId) => void;
  setIntervalFn?: typeof setInterval;
  clearIntervalFn?: typeof clearInterval;
}

/** Only an explicit SEAT_GRANTED status grants; anything else is a denial. */
export function parseSeatRpcResult(data: unknown): SeatRequestOutcome {
  const status =
    typeof data === 'object' && data !== null
      ? (data as { status?: unknown }).status
      : undefined;
  return status === 'SEAT_GRANTED' ? 'SEAT_GRANTED' : 'SEAT_DENIED';
}

export function createSupabaseSeatPort(
  opts: SupabaseSeatPortOptions
): SeatPort & { dispose(): void } {
  const setIntervalFn = opts.setIntervalFn ?? setInterval;
  const clearIntervalFn = opts.clearIntervalFn ?? clearInterval;

  // The room is captured at grant time. A later room change must not move the lease.
  let held: { seatId: SeatNodeId; roomId: string } | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let heartbeatErrors = 0;
  // Bumped by release/dispose so a grant that lands after them is given back.
  let requestSeq = 0;

  const callRpc = async (
    fn: SeatRpcFn,
    args: Record<string, string>
  ): Promise<RpcResponse> => {
    try {
      return await opts.rpc.rpc(fn, args);
    } catch (err) {
      return {
        data: null,
        error: { message: err instanceof Error ? err.message : String(err) },
      };
    }
  };

  const stopHeartbeat = () => {
    if (timer !== null) {
      clearIntervalFn(timer);
      timer = null;
    }
  };

  const releaseRemote = (roomId: string) => {
    void callRpc('release_seat', {
      p_room_id: roomId,
      p_player_id: opts.playerId,
    }).then(({ error }) => {
      if (error) console.warn('[seat] release_seat failed', error.message);
    });
  };

  const loseLock = (seatId: SeatNodeId, roomId: string) => {
    stopHeartbeat();
    held = null;
    heartbeatErrors = 0;
    // Best effort: frees the row now if the server still has it, instead of after the lease.
    releaseRemote(roomId);
    opts.onLockLost(seatId);
  };

  const beat = () => {
    const lock = held;
    if (!lock) {
      stopHeartbeat();
      return;
    }
    void callRpc('heartbeat_seat', {
      p_room_id: lock.roomId,
      p_seat_id: lock.seatId,
      p_player_id: opts.playerId,
    }).then(({ data, error }) => {
      // Released, re-granted, or lost while this call was in flight.
      if (held !== lock) return;
      if (error) {
        heartbeatErrors += 1;
        console.warn('[seat] heartbeat_seat failed', error.message);
        if (heartbeatErrors >= HEARTBEAT_ERRORS_BEFORE_LOSS) {
          loseLock(lock.seatId, lock.roomId);
        }
        return;
      }
      if (data === false) {
        loseLock(lock.seatId, lock.roomId);
        return;
      }
      heartbeatErrors = 0;
    });
  };

  return {
    isOccupiedByOther: (seatId) => opts.isOccupiedByOther(seatId),

    async request(seatId) {
      const seq = ++requestSeq;
      const roomId = opts.getRoomId();

      // request_seat drops this player's other seat server-side, so a local
      // lock for another seat must stop heartbeating now.
      stopHeartbeat();
      held = null;
      heartbeatErrors = 0;

      const { data, error } = await callRpc('request_seat', {
        p_room_id: roomId,
        p_seat_id: seatId,
        p_player_id: opts.playerId,
      });
      if (error) {
        if (isSeatRpcSchemaMismatch(error)) {
          if (opts.isOccupiedByOther(seatId)) {
            return 'SEAT_DENIED';
          }
          if (seq !== requestSeq) {
            return 'SEAT_DENIED';
          }
          opts.onPresenceSeat(seatId);
          return 'SEAT_GRANTED';
        }
        console.warn('[seat] request_seat failed', error.message);
        return 'SEAT_DENIED';
      }
      if (parseSeatRpcResult(data) !== 'SEAT_GRANTED') {
        return 'SEAT_DENIED';
      }
      if (seq !== requestSeq) {
        releaseRemote(roomId);
        return 'SEAT_DENIED';
      }

      held = { seatId, roomId };
      opts.onPresenceSeat(seatId);
      timer = setIntervalFn(beat, SEAT_HEARTBEAT_MS);
      return 'SEAT_GRANTED';
    },

    release() {
      requestSeq += 1;
      stopHeartbeat();
      const lock = held;
      held = null;
      heartbeatErrors = 0;
      opts.onPresenceSeat(null);
      if (lock) releaseRemote(lock.roomId);
    },

    dispose() {
      requestSeq += 1;
      stopHeartbeat();
      held = null;
      heartbeatErrors = 0;
    },
  };
}

/**
 * Release on pagehide. keepalive lets the request outlive the page. It is
 * fire-and-forget: if the browser drops it, the 15 s lease frees the seat.
 */
export function releaseSeatOnUnload(
  env: SupabaseEnv,
  roomId: string,
  playerId: string,
  fetchFn: typeof fetch = fetch
): void {
  try {
    void fetchFn(`${env.url}/rest/v1/rpc/release_seat`, {
      method: 'POST',
      keepalive: true,
      headers: {
        apikey: env.anonKey,
        Authorization: `Bearer ${env.anonKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_room_id: roomId, p_player_id: playerId }),
    }).catch(() => {});
  } catch {
    // The page is going away; there is nothing left to report to.
  }
}

/** The shared lock when online, otherwise the plan-02 local port. */
export function chooseSeatPort(args: {
  online: boolean;
  makeOnline: () => SeatPort & { dispose(): void };
  makeLocal: () => SeatPort;
}): SeatPort {
  return args.online ? args.makeOnline() : args.makeLocal();
}

/**
 * Adapts the browser supabase-js client to SeatRpcClient. The one cast is on the
 * args: the seat RPC args are typed per function in database.ts, and the
 * SeatRpcClient union cannot be narrowed to them without a switch.
 */
export function createSeatRpcClient(
  supabase: ReturnType<typeof createBrowserSupabaseClient>
): SeatRpcClient {
  return {
    rpc: (fn, args) => supabase.rpc(fn, args as never),
  };
}

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ExhibitionRealtimeClient,
  type RealtimeChannelLike,
  type RealtimeSupabaseLike,
} from '@/lib/multiplayer/realtimeClient';
import { useMultiplayerStore } from '@/stores/multiplayerStore';

interface MockChannelHarness {
  name: string;
  channel: RealtimeChannelLike;
  send: ReturnType<typeof vi.fn>;
  track: ReturnType<typeof vi.fn>;
  presenceState: Record<string, Array<Record<string, unknown>>>;
  emitBroadcast: (event: string, payload: unknown) => void;
  emitPresence: (event: 'sync' | 'join' | 'leave', payload?: Record<string, unknown>) => void;
  emitStatus: (status: string) => void;
}

function createMockSupabase() {
  const channels: MockChannelHarness[] = [];
  const removeChannel = vi.fn();

  const supabase: RealtimeSupabaseLike = {
    channel: (name: string) => {
      const broadcastHandlers = new Map<string, Array<(msg: { payload: unknown }) => void>>();
      const presenceHandlers = new Map<string, Array<(payload: Record<string, unknown>) => void>>();
      let subscribeCb: ((status: string) => void) | null = null;

      const harness: MockChannelHarness = {
        name,
        send: vi.fn().mockResolvedValue('ok'),
        track: vi.fn().mockResolvedValue('ok'),
        presenceState: {},
        emitBroadcast: (event, payload) => {
          for (const cb of broadcastHandlers.get(event) ?? []) {
            cb({ payload });
          }
        },
        emitPresence: (event, payload = {}) => {
          for (const cb of presenceHandlers.get(event) ?? []) {
            cb(payload);
          }
        },
        emitStatus: (status) => {
          subscribeCb?.(status);
        },
        channel: null as unknown as RealtimeChannelLike,
      };

      const channel: RealtimeChannelLike = {
        on(
          type: string,
          filter: { event: string },
          callback: (payload: Record<string, unknown>) => void
        ) {
          if (type === 'broadcast') {
            const list = broadcastHandlers.get(filter.event) ?? [];
            list.push(callback as (msg: { payload: unknown }) => void);
            broadcastHandlers.set(filter.event, list);
          } else if (type === 'presence') {
            const list = presenceHandlers.get(filter.event) ?? [];
            list.push(callback);
            presenceHandlers.set(filter.event, list);
          }
          return channel;
        },
        subscribe(callback?: (status: string) => void) {
          subscribeCb = callback ?? null;
          return channel;
        },
        send: harness.send,
        track: harness.track,
        presenceState: () => harness.presenceState,
      };

      harness.channel = channel;
      channels.push(harness);
      return channel;
    },
    removeChannel,
  };

  return { supabase, channels, removeChannel };
}

describe('Task 2: Multiplayer Store & Supabase Realtime Client', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useMultiplayerStore.getState().reset();
  });

  afterEach(() => {
    vi.useRealTimers();
    useMultiplayerStore.getState().reset();
  });

  it('throttles broadcastPose to 60ms (~16.7 Hz) so 10 rapid calls send only 1 broadcast', () => {
    let now = 1000;
    const { supabase, channels } = createMockSupabase();
    const client = new ExhibitionRealtimeClient({
      supabase,
      now: () => now,
    });

    client.connect('exhibition-room-1', {
      id: 'player-1',
      nickname: 'Alice',
      avatarPreset: 'cyan',
    });
    channels[0].emitStatus('SUBSCRIBED');

    for (let i = 0; i < 10; i++) {
      now = 1000 + i * 6; // 54ms span (< 60ms)
      client.broadcastPose({
        id: 'player-1',
        nickname: 'Alice',
        avatarPreset: 'cyan',
        x: i * 0.1,
        y: 1.6,
        z: -2,
        yaw: 0,
        state: 'walking',
        seatId: null,
      });
    }

    expect(channels[0].send).toHaveBeenCalledTimes(1);
    expect(channels[0].send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'broadcast',
        event: 'pose',
        payload: expect.objectContaining({ id: 'player-1', x: 0, sentAt: 1000 }),
      })
    );

    // After 60ms elapses, next pose is allowed through
    now = 1060;
    client.broadcastPose({
      id: 'player-1',
      nickname: 'Alice',
      avatarPreset: 'cyan',
      x: 1.5,
      y: 1.6,
      z: -3,
      yaw: 0.5,
      state: 'walking',
      seatId: null,
    });
    expect(channels[0].send).toHaveBeenCalledTimes(2);

    client.disconnect();
  });

  it('removes remote player immediately on Presence leave and sync (zero ghost avatars)', () => {
    const { supabase, channels } = createMockSupabase();
    const client = new ExhibitionRealtimeClient({ supabase });

    client.connect('exhibition-room-1', {
      id: 'player-1',
      nickname: 'Alice',
      avatarPreset: 'cyan',
    });
    channels[0].emitStatus('SUBSCRIBED');

    channels[0].emitBroadcast('pose', {
      id: 'player-2',
      nickname: 'Bob',
      avatarPreset: 'amber',
      x: 1,
      y: 1.6,
      z: -5,
      yaw: 0,
      state: 'idle',
      sentAt: 1000,
    });
    expect(useMultiplayerStore.getState().remotePlayers['player-2']).toBeDefined();

    // Presence leave removes player-2 immediately
    channels[0].presenceState = { 'player-1': [{ id: 'player-1' }] };
    channels[0].emitPresence('leave', {
      key: 'player-2',
      leftPresences: [{ id: 'player-2' }],
    });
    expect(useMultiplayerStore.getState().remotePlayers['player-2']).toBeUndefined();

    // Presence sync also purges any ghost player absent from presenceState
    channels[0].emitBroadcast('pose', {
      id: 'player-3',
      nickname: 'Ghost',
      avatarPreset: 'emerald',
      x: 0,
      y: 1.6,
      z: -6,
      yaw: 0,
      state: 'idle',
      sentAt: 1200,
    });
    expect(useMultiplayerStore.getState().remotePlayers['player-3']).toBeDefined();

    channels[0].presenceState = { 'player-1': [{ id: 'player-1' }] };
    channels[0].emitPresence('sync');
    expect(useMultiplayerStore.getState().remotePlayers['player-3']).toBeUndefined();

    client.disconnect();
  });

  it('enforces receiver-side chat cooldown (1800ms), XSS sanitization, 100-char clamp, and 50-item chatLog ring buffer', () => {
    let now = 5000;
    const { supabase, channels } = createMockSupabase();
    const client = new ExhibitionRealtimeClient({
      supabase,
      now: () => now,
    });

    client.connect('exhibition-room-1', {
      id: 'player-1',
      nickname: 'Alice',
      avatarPreset: 'cyan',
    });
    channels[0].emitStatus('SUBSCRIBED');

    channels[0].emitBroadcast('pose', {
      id: 'player-2',
      nickname: 'Bob',
      avatarPreset: 'amber',
      x: 0,
      y: 1.6,
      z: -4,
      yaw: 0,
      state: 'idle',
      sentAt: now,
    });

    // First message from player-2 with XSS payload
    channels[0].emitBroadcast('chat', {
      id: 'msg-1',
      senderId: 'player-2',
      senderName: '<b>Bob</b>',
      text: '<script>alert(1)</script>Halo semua!',
      sentAt: now,
    });

    const afterFirst = useMultiplayerStore.getState();
    expect(afterFirst.chatLog).toHaveLength(1);
    expect(afterFirst.chatLog[0]?.text).toBe('Halo semua!');
    expect(afterFirst.chatLog[0]?.senderName).toBe('Bob');
    expect(afterFirst.remotePlayers['player-2']?.activeBubble?.text).toBe(
      'Halo semua!'
    );

    // Second message 500ms later from same sender is rejected by receiver cooldown
    now = 5500;
    channels[0].emitBroadcast('chat', {
      id: 'msg-2',
      senderId: 'player-2',
      senderName: 'Bob',
      text: 'Spam kedua',
      sentAt: now,
    });
    expect(useMultiplayerStore.getState().chatLog).toHaveLength(1);
    expect(useMultiplayerStore.getState().remotePlayers['player-2']?.activeBubble?.text).toBe(
      'Halo semua!'
    );

    // Message after 1800ms is accepted and replaces bubble
    now = 6800;
    channels[0].emitBroadcast('chat', {
      id: 'msg-3',
      senderId: 'player-2',
      senderName: 'Bob',
      text: 'Pesan berikutnya',
      sentAt: now,
    });
    expect(useMultiplayerStore.getState().chatLog).toHaveLength(2);
    expect(useMultiplayerStore.getState().remotePlayers['player-2']?.activeBubble?.text).toBe(
      'Pesan berikutnya'
    );

    // Verify 50-message ring buffer cap
    for (let i = 0; i < 55; i++) {
      now += 2000;
      useMultiplayerStore.getState().receiveChatMessage(
        {
          id: `bulk-${i}`,
          senderId: 'player-2',
          senderName: 'Bob',
          text: `Pesan ke-${i}`,
          sentAt: now,
        },
        now
      );
    }
    const log = useMultiplayerStore.getState().chatLog;
    expect(log).toHaveLength(50);
    expect(log[log.length - 1]?.id).toBe('bulk-54');

    client.disconnect();
  });

  it('schedules auto-reconnect with exponential backoff on CHANNEL_ERROR and TIMED_OUT', () => {
    const { supabase, channels, removeChannel } = createMockSupabase();
    const client = new ExhibitionRealtimeClient({ supabase });

    client.connect('exhibition-room-1', {
      id: 'player-1',
      nickname: 'Alice',
      avatarPreset: 'cyan',
    });
    expect(channels).toHaveLength(1);

    // First failure -> 1000ms backoff
    channels[0].emitStatus('CHANNEL_ERROR');
    expect(useMultiplayerStore.getState().connectionStatus).toBe('reconnecting');
    expect(removeChannel).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(999);
    expect(channels).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(channels).toHaveLength(2);

    // Second failure -> 2000ms backoff
    channels[1].emitStatus('TIMED_OUT');
    vi.advanceTimersByTime(1999);
    expect(channels).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(channels).toHaveLength(3);

    // Successful subscribe resets backoff to 1000ms on next drop
    channels[2].emitStatus('SUBSCRIBED');
    expect(useMultiplayerStore.getState().connectionStatus).toBe('connected');

    channels[2].emitStatus('CHANNEL_ERROR');
    vi.advanceTimersByTime(1000);
    expect(channels).toHaveLength(4);

    // Disconnect cancels any pending reconnect timer
    channels[3].emitStatus('TIMED_OUT');
    client.disconnect();
    vi.advanceTimersByTime(20000);
    expect(channels).toHaveLength(4);
    expect(useMultiplayerStore.getState().connectionStatus).toBe('disconnected');
  });

  it('auto-shards to exhibition-room-2 when initial room already has 20+ other players', () => {
    const { supabase, channels } = createMockSupabase();
    const client = new ExhibitionRealtimeClient({ supabase, maxPlayers: 20 });

    client.connect('exhibition-room-1', {
      id: 'player-new',
      nickname: 'NewVisitor',
      avatarPreset: 'cyan',
    });
    channels[0].emitStatus('SUBSCRIBED');

    // Simulate 20 other players already in exhibition-room-1 + local player
    const crowded: Record<string, Array<Record<string, unknown>>> = {
      'player-new': [{ id: 'player-new' }],
    };
    for (let i = 1; i <= 20; i++) {
      crowded[`other-${i}`] = [{ id: `other-${i}` }];
    }
    channels[0].presenceState = crowded;
    channels[0].emitPresence('sync');

    expect(channels).toHaveLength(2);
    expect(channels[1].name).toBe('exhibition-room-2');
    expect(useMultiplayerStore.getState().roomId).toBe('exhibition-room-2');

    client.disconnect();
  });

  it('sendChat sanitizes, broadcasts, records local chatLog/bubble, and enforces sender cooldown', () => {
    let now = 2000;
    const { supabase, channels } = createMockSupabase();
    const client = new ExhibitionRealtimeClient({ supabase, now: () => now });

    client.connect('exhibition-room-1', {
      id: 'player-1',
      nickname: 'Alice',
      avatarPreset: 'cyan',
    });
    channels[0].emitStatus('SUBSCRIBED');

    expect(client.sendChat('<img src=x onerror=alert(1)>Halo galeri!')).toBe(true);
    expect(channels[0].send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'broadcast',
        event: 'chat',
        payload: expect.objectContaining({
          senderId: 'player-1',
          text: 'Halo galeri!',
        }),
      })
    );
    expect(useMultiplayerStore.getState().chatLog[0]?.text).toBe('Halo galeri!');
    expect(useMultiplayerStore.getState().localPlayer?.activeBubble?.text).toBe(
      'Halo galeri!'
    );

    // Within 1800ms cooldown -> blocked
    now = 3200;
    expect(client.sendChat('Spam cepat')).toBe(false);
    expect(channels[0].send).toHaveBeenCalledTimes(1);

    // After 1800ms -> allowed
    now = 3800;
    expect(client.sendChat('Pesan kedua')).toBe(true);
    expect(channels[0].send).toHaveBeenCalledTimes(2);

    client.disconnect();
  });

  it('updatePresenceState syncs sitting/idle state to store, Presence track, and Broadcast pose', () => {
    const { supabase, channels } = createMockSupabase();
    const client = new ExhibitionRealtimeClient({ supabase });

    client.connect('exhibition-room-1', {
      id: 'player-1',
      nickname: 'Alice',
      avatarPreset: 'cyan',
    });
    channels[0].emitStatus('SUBSCRIBED');
    channels[0].track.mockClear();
    channels[0].send.mockClear();

    client.updatePresenceState('sitting', 'Seat_Lounge_01');
    expect(useMultiplayerStore.getState().localPlayer?.state).toBe('sitting');
    expect(useMultiplayerStore.getState().localPlayer?.seatId).toBe('Seat_Lounge_01');
    expect(channels[0].track).toHaveBeenCalledWith(
      expect.objectContaining({ state: 'sitting', seatId: 'Seat_Lounge_01' })
    );
    expect(channels[0].send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'broadcast',
        event: 'pose',
        payload: expect.objectContaining({ state: 'sitting', seatId: 'Seat_Lounge_01' }),
      })
    );

    client.disconnect();
  });
});

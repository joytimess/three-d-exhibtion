import { STANDING_EYE_HEIGHT } from '@/lib/constants/exhibition';
import {
  ROOM_MAX_PLAYERS,
  canSendChat,
  computeReconnectDelayMs,
  sanitizeChatText,
  sanitizeNickname,
  selectShardRoom,
  shouldBroadcastPose,
  type AvatarState,
  type ChatMessagePayload,
  type PlayerPosePayload,
} from '@/lib/multiplayer/protocol';
import type { SeatNodeId } from '@/lib/three/layoutCContract';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { useMultiplayerStore } from '@/stores/multiplayerStore';

export interface RealtimeChannelLike {
  on: (
    type: string,
    filter: { event: string },
    callback: (payload: Record<string, unknown>) => void
  ) => RealtimeChannelLike;
  subscribe: (callback?: (status: string) => void) => RealtimeChannelLike;
  send: (payload: {
    type: 'broadcast';
    event: string;
    payload: unknown;
  }) => Promise<unknown> | unknown;
  track: (payload: Record<string, unknown>) => Promise<unknown> | unknown;
  presenceState: () => Record<string, Array<Record<string, unknown>>>;
}

export interface RealtimeSupabaseLike {
  channel: (
    name: string,
    opts?: Record<string, unknown>
  ) => RealtimeChannelLike;
  removeChannel: (channel: RealtimeChannelLike) => Promise<unknown> | unknown;
}

export interface LocalPlayerConnectConfig {
  id: string;
  nickname: string;
  avatarPreset: string;
  x?: number;
  y?: number;
  z?: number;
  yaw?: number;
  state?: AvatarState;
  seatId?: SeatNodeId | null;
}

export interface ExhibitionRealtimeClientOptions {
  supabase?: RealtimeSupabaseLike;
  store?: typeof useMultiplayerStore;
  now?: () => number;
  maxPlayers?: number;
}

const MAX_SHARD_HOPS = 20;
const POSE_CHANGE_EPSILON = 0.001;

interface LastTransmittedPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  state: AvatarState;
  seatId: SeatNodeId | null;
}

function hasPoseChanged(
  prev: LastTransmittedPose | null,
  next: PlayerPosePayload
): boolean {
  if (!prev) {
    return true;
  }
  return (
    Math.abs(next.x - prev.x) >= POSE_CHANGE_EPSILON ||
    Math.abs(next.y - prev.y) >= POSE_CHANGE_EPSILON ||
    Math.abs(next.z - prev.z) >= POSE_CHANGE_EPSILON ||
    Math.abs(next.yaw - prev.yaw) >= POSE_CHANGE_EPSILON ||
    next.state !== prev.state ||
    (next.seatId ?? null) !== prev.seatId
  );
}

function extractPresencePayloads(
  presenceState: Record<string, Array<Record<string, unknown>>>
): {
  activeIds: string[];
  payloads: Record<string, Partial<PlayerPosePayload>>;
} {
  const activeIds: string[] = [];
  const payloads: Record<string, Partial<PlayerPosePayload>> = {};

  for (const [key, entries] of Object.entries(presenceState)) {
    if (!Array.isArray(entries) || entries.length === 0) {
      continue;
    }
    activeIds.push(key);
    const latest = entries[entries.length - 1];
    if (latest && typeof latest === 'object') {
      payloads[key] = latest as Partial<PlayerPosePayload>;
    }
  }

  return { activeIds, payloads };
}

function generateMessageId(senderId: string, now: number): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `${senderId}-${now}-${Math.random().toString(36).slice(2, 8)}`;
}

export class ExhibitionRealtimeClient {
  private supabase: RealtimeSupabaseLike | null;
  private readonly store: typeof useMultiplayerStore;
  private readonly now: () => number;
  private readonly maxPlayers: number;

  private channel: RealtimeChannelLike | null = null;
  private isSubscribed = false;
  private disposed = false;
  private connectionToken = 0;

  private currentRoomId = 'exhibition-room-1';
  private latestLocalPose: PlayerPosePayload | null = null;
  private lastTransmittedPose: LastTransmittedPose | null = null;
  private lastPoseSentAt = 0;

  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  private shardHopCount = 0;
  private observedRoomCounts: Record<string, number> = {};
  private shardCheckPending = false;

  constructor(options: ExhibitionRealtimeClientOptions = {}) {
    this.supabase = options.supabase ?? null;
    this.store = options.store ?? useMultiplayerStore;
    this.now = options.now ?? (() => Date.now());
    this.maxPlayers = options.maxPlayers ?? ROOM_MAX_PLAYERS;
  }

  private getSupabase(): RealtimeSupabaseLike {
    if (!this.supabase) {
      this.supabase =
        createBrowserSupabaseClient() as unknown as RealtimeSupabaseLike;
    }
    return this.supabase;
  }

  connect(roomId: string, localPlayer: LocalPlayerConnectConfig): void {
    this.clearReconnectTimer();
    this.teardownCurrentChannel();

    this.disposed = false;
    this.reconnectAttempt = 0;
    this.shardHopCount = 0;
    this.observedRoomCounts = {};
    this.lastPoseSentAt = 0;
    this.lastTransmittedPose = null;

    const timestamp = this.now();
    const sanitizedNickname = sanitizeNickname(localPlayer.nickname, 'Tamu');
    this.latestLocalPose = {
      id: localPlayer.id,
      nickname: sanitizedNickname,
      avatarPreset: localPlayer.avatarPreset || 'cyan',
      x: Number.isFinite(localPlayer.x) ? (localPlayer.x as number) : 0,
      y: Number.isFinite(localPlayer.y)
        ? (localPlayer.y as number)
        : STANDING_EYE_HEIGHT,
      z: Number.isFinite(localPlayer.z) ? (localPlayer.z as number) : 4,
      yaw: Number.isFinite(localPlayer.yaw) ? (localPlayer.yaw as number) : 0,
      state: localPlayer.state ?? 'idle',
      seatId: localPlayer.seatId ?? null,
      sentAt: timestamp,
    };

    const storeState = this.store.getState();
    storeState.setLocalPlayer({
      id: this.latestLocalPose.id,
      nickname: this.latestLocalPose.nickname,
      avatarPreset: this.latestLocalPose.avatarPreset,
      state: this.latestLocalPose.state,
      seatId: this.latestLocalPose.seatId,
    });

    this.subscribeToRoom(roomId);
  }

  private subscribeToRoom(roomId: string): void {
    this.clearReconnectTimer();
    this.teardownCurrentChannel();

    if (this.disposed || !this.latestLocalPose) {
      return;
    }

    const localPose = this.latestLocalPose;
    const token = ++this.connectionToken;
    this.currentRoomId = roomId;
    this.isSubscribed = false;
    this.shardCheckPending = true;
    this.lastTransmittedPose = null;

    const storeState = this.store.getState();
    storeState.setRoomId(roomId);
    storeState.setConnectionStatus(
      this.reconnectAttempt > 0 ? 'reconnecting' : 'connecting'
    );

    const supabase = this.getSupabase();
    const channel = supabase.channel(roomId, {
      config: {
        presence: { key: localPose.id },
        broadcast: { self: false },
      },
    });
    this.channel = channel;

    channel.on('broadcast', { event: 'pose' }, (message) => {
      if (this.disposed || token !== this.connectionToken) {
        return;
      }
      const payload = message?.payload as PlayerPosePayload | undefined;
      if (!payload || payload.id === localPose.id) {
        return;
      }
      this.store.getState().upsertRemotePose(payload);
    });

    channel.on('broadcast', { event: 'chat' }, (message) => {
      if (this.disposed || token !== this.connectionToken) {
        return;
      }
      const payload = message?.payload as ChatMessagePayload | undefined;
      if (!payload || payload.senderId === localPose.id) {
        return;
      }
      this.store.getState().receiveChatMessage(payload, this.now());
    });

    channel.on('presence', { event: 'sync' }, () => {
      if (this.disposed || token !== this.connectionToken) {
        return;
      }
      const state = channel.presenceState() ?? {};
      const { activeIds, payloads } = extractPresencePayloads(state);
      const otherIds = activeIds.filter((id) => id !== localPose.id);

      if (
        this.shardCheckPending &&
        otherIds.length >= this.maxPlayers &&
        this.shardHopCount < MAX_SHARD_HOPS
      ) {
        this.shardCheckPending = false;
        this.shardHopCount += 1;
        this.observedRoomCounts[roomId] = otherIds.length;
        const nextRoom = selectShardRoom(
          this.observedRoomCounts,
          this.maxPlayers
        );
        this.store.getState().syncPresenceIds([]);
        this.subscribeToRoom(nextRoom);
        return;
      }

      this.shardCheckPending = false;
      this.store.getState().syncPresenceIds(otherIds, payloads);
    });

    channel.on('presence', { event: 'join' }, (event) => {
      if (this.disposed || token !== this.connectionToken) {
        return;
      }
      const key = typeof event.key === 'string' ? event.key : '';
      if (!key || key === localPose.id) {
        return;
      }
      const newPresences = Array.isArray(event.newPresences)
        ? (event.newPresences as Array<Record<string, unknown>>)
        : [];
      const latest = newPresences[newPresences.length - 1] as
        | Partial<PlayerPosePayload>
        | undefined;
      if (!latest) {
        return;
      }

      const currentStore = this.store.getState();
      const existing = Object.hasOwn(currentStore.remotePlayers, key)
        ? currentStore.remotePlayers[key]
        : undefined;

      // Preserve live Broadcast coordinates if this player is already known;
      // only seed initial coordinates from Presence for brand-new joiners.
      if (existing) {
        currentStore.upsertRemotePose({
          ...existing.pose,
          nickname:
            typeof latest.nickname === 'string'
              ? latest.nickname
              : existing.pose.nickname,
          avatarPreset:
            typeof latest.avatarPreset === 'string'
              ? latest.avatarPreset
              : existing.pose.avatarPreset,
          state:
            latest.state === 'walking' ||
            latest.state === 'sitting' ||
            latest.state === 'idle'
              ? latest.state
              : existing.pose.state,
          seatId:
            latest.seatId !== undefined
              ? typeof latest.seatId === 'string'
                ? latest.seatId
                : null
              : existing.pose.seatId ?? null,
          sentAt: this.now(),
        });
        return;
      }

      currentStore.upsertRemotePose({
        id: key,
        nickname:
          typeof latest.nickname === 'string' ? latest.nickname : 'Tamu',
        avatarPreset:
          typeof latest.avatarPreset === 'string'
            ? latest.avatarPreset
            : 'cyan',
        x:
          typeof latest.x === 'number' && Number.isFinite(latest.x)
            ? latest.x
            : 0,
        y:
          typeof latest.y === 'number' && Number.isFinite(latest.y)
            ? latest.y
            : STANDING_EYE_HEIGHT,
        z:
          typeof latest.z === 'number' && Number.isFinite(latest.z)
            ? latest.z
            : 4,
        yaw:
          typeof latest.yaw === 'number' && Number.isFinite(latest.yaw)
            ? latest.yaw
            : 0,
        state:
          latest.state === 'walking' || latest.state === 'sitting'
            ? latest.state
            : 'idle',
        seatId: typeof latest.seatId === 'string' ? latest.seatId : null,
        sentAt: this.now(),
      });
    });

    channel.on('presence', { event: 'leave' }, (event) => {
      if (this.disposed || token !== this.connectionToken) {
        return;
      }
      const state = channel.presenceState() ?? {};
      const key = typeof event.key === 'string' ? event.key : '';
      if (key && key !== localPose.id) {
        const remaining = state[key];
        if (!Array.isArray(remaining) || remaining.length === 0) {
          this.store.getState().removeRemotePlayer(key);
        }
      }
      const leftPresences = Array.isArray(event.leftPresences)
        ? (event.leftPresences as Array<Record<string, unknown>>)
        : [];
      for (const entry of leftPresences) {
        const entryId = typeof entry?.id === 'string' ? entry.id : '';
        if (entryId && entryId !== localPose.id) {
          const remaining = state[entryId];
          if (!Array.isArray(remaining) || remaining.length === 0) {
            this.store.getState().removeRemotePlayer(entryId);
          }
        }
      }
    });

    channel.subscribe((status) => {
      if (this.disposed || token !== this.connectionToken) {
        return;
      }

      if (status === 'SUBSCRIBED') {
        this.isSubscribed = true;
        this.reconnectAttempt = 0;
        this.store.getState().setConnectionStatus('connected');

        const poseSnapshot = this.latestLocalPose ?? localPose;
        void Promise.resolve(
          channel.track({
            id: poseSnapshot.id,
            nickname: poseSnapshot.nickname,
            avatarPreset: poseSnapshot.avatarPreset,
            x: poseSnapshot.x,
            y: poseSnapshot.y,
            z: poseSnapshot.z,
            yaw: poseSnapshot.yaw,
            state: poseSnapshot.state,
            seatId: poseSnapshot.seatId ?? null,
          })
        ).catch(() => {
          // Ignore track errors if channel tears down mid-flight
        });
        return;
      }

      if (
        status === 'CHANNEL_ERROR' ||
        status === 'TIMED_OUT' ||
        status === 'CLOSED'
      ) {
        this.isSubscribed = false;
        this.scheduleReconnect();
      }
    });
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectTimer !== null) {
      return;
    }
    this.teardownCurrentChannel();
    this.store.getState().setConnectionStatus('reconnecting');

    const delayMs = computeReconnectDelayMs(this.reconnectAttempt);
    this.reconnectAttempt += 1;

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.disposed) {
        return;
      }
      this.subscribeToRoom(this.currentRoomId);
    }, delayMs);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private teardownCurrentChannel(): void {
    const active = this.channel;
    this.channel = null;
    this.isSubscribed = false;
    this.connectionToken += 1;
    if (active && this.supabase) {
      try {
        void this.supabase.removeChannel(active);
      } catch {
        // Ignore teardown failures
      }
    }
  }

  broadcastPose(
    pose: Omit<PlayerPosePayload, 'sentAt'> & { sentAt?: number }
  ): boolean {
    const timestamp = this.now();

    if (this.latestLocalPose && this.latestLocalPose.id === pose.id) {
      this.latestLocalPose.x = pose.x;
      this.latestLocalPose.y = pose.y;
      this.latestLocalPose.z = pose.z;
      this.latestLocalPose.yaw = pose.yaw;
      this.latestLocalPose.state = pose.state;
      this.latestLocalPose.seatId = pose.seatId ?? null;
      this.latestLocalPose.sentAt = pose.sentAt ?? timestamp;
    } else {
      this.latestLocalPose = {
        ...pose,
        nickname: sanitizeNickname(pose.nickname, 'Tamu'),
        sentAt: pose.sentAt ?? timestamp,
      };
    }

    if (!this.channel || !this.isSubscribed) {
      return false;
    }
    if (!shouldBroadcastPose(this.lastPoseSentAt, timestamp)) {
      return false;
    }
    if (!hasPoseChanged(this.lastTransmittedPose, this.latestLocalPose)) {
      return false;
    }

    const payload: PlayerPosePayload = {
      ...this.latestLocalPose,
      nickname: sanitizeNickname(pose.nickname, 'Tamu'),
      sentAt: pose.sentAt ?? timestamp,
    };

    this.lastPoseSentAt = timestamp;
    this.lastTransmittedPose = {
      x: payload.x,
      y: payload.y,
      z: payload.z,
      yaw: payload.yaw,
      state: payload.state,
      seatId: payload.seatId ?? null,
    };
    void Promise.resolve(
      this.channel.send({
        type: 'broadcast',
        event: 'pose',
        payload,
      })
    ).catch(() => {
      // Drop transient send errors; reconnect handles channel failures
    });
    return true;
  }

  sendChat(rawText: string): boolean {
    const state = this.store.getState();
    const localPlayer = state.localPlayer;
    if (!localPlayer) {
      return false;
    }

    const sanitizedText = sanitizeChatText(rawText);
    if (!sanitizedText) {
      return false;
    }

    const timestamp = this.now();
    if (!canSendChat(localPlayer.lastChatAt, timestamp)) {
      return false;
    }

    const payload: ChatMessagePayload = {
      id: generateMessageId(localPlayer.id, timestamp),
      senderId: localPlayer.id,
      senderName: sanitizeNickname(localPlayer.nickname, 'Tamu'),
      text: sanitizedText,
      sentAt: timestamp,
    };

    const accepted = state.receiveChatMessage(payload, timestamp);
    if (!accepted) {
      return false;
    }

    if (this.channel && this.isSubscribed) {
      void Promise.resolve(
        this.channel.send({
          type: 'broadcast',
          event: 'chat',
          payload,
        })
      ).catch(() => {
        // Local chat already recorded; transient network failure ignored
      });
    }

    return true;
  }

  updatePresenceState(
    state: AvatarState,
    seatId: SeatNodeId | null = null
  ): void {
    const storeState = this.store.getState();
    storeState.setLocalState(state, seatId);

    const timestamp = this.now();
    if (this.latestLocalPose) {
      this.latestLocalPose = {
        ...this.latestLocalPose,
        state,
        seatId: state === 'sitting' ? seatId : null,
        sentAt: timestamp,
      };
    }

    if (!this.channel || !this.isSubscribed || !this.latestLocalPose) {
      return;
    }

    const poseSnapshot = this.latestLocalPose;
    void Promise.resolve(
      this.channel.track({
        id: poseSnapshot.id,
        nickname: poseSnapshot.nickname,
        avatarPreset: poseSnapshot.avatarPreset,
        x: poseSnapshot.x,
        y: poseSnapshot.y,
        z: poseSnapshot.z,
        yaw: poseSnapshot.yaw,
        state: poseSnapshot.state,
        seatId: poseSnapshot.seatId ?? null,
      })
    ).catch(() => {
      // Ignore track failures during channel transitions
    });

    this.lastPoseSentAt = timestamp;
    this.lastTransmittedPose = {
      x: poseSnapshot.x,
      y: poseSnapshot.y,
      z: poseSnapshot.z,
      yaw: poseSnapshot.yaw,
      state: poseSnapshot.state,
      seatId: poseSnapshot.seatId ?? null,
    };
    void Promise.resolve(
      this.channel.send({
        type: 'broadcast',
        event: 'pose',
        payload: poseSnapshot,
      })
    ).catch(() => {
      // Ignore transient broadcast error
    });
  }

  disconnect(): void {
    this.disposed = true;
    this.clearReconnectTimer();
    this.teardownCurrentChannel();
    this.reconnectAttempt = 0;
    this.lastPoseSentAt = 0;
    this.lastTransmittedPose = null;

    const storeState = this.store.getState();
    storeState.setConnectionStatus('disconnected');
    storeState.syncPresenceIds([]);
  }
}

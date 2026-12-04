import { create } from 'zustand';
import { STANDING_EYE_HEIGHT, SEGMENT_LENGTH } from '@/lib/constants/exhibition';
import {
  BUBBLE_TTL_MS,
  ROOM_PREFIX,
  canSendChat,
  sanitizeChatText,
  sanitizeNickname,
  type AvatarState,
  type ChatMessagePayload,
  type PlayerPosePayload,
} from '@/lib/multiplayer/protocol';

export type ConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting';

export interface ActiveBubble {
  id: string;
  text: string;
  expiresAt: number;
}

export interface RemotePlayerRecord {
  pose: PlayerPosePayload;
  activeBubble: ActiveBubble | null;
  lastChatAt: number | null;
}

export interface LocalPlayerState {
  id: string;
  nickname: string;
  avatarPreset: string;
  state: AvatarState;
  seatId: string | null;
  activeBubble: ActiveBubble | null;
  lastChatAt: number | null;
}

export interface SetLocalPlayerInput {
  id: string;
  nickname: string;
  avatarPreset: string;
  state?: AvatarState;
  seatId?: string | null;
}

export interface MultiplayerStoreState {
  roomId: string;
  connectionStatus: ConnectionStatus;
  localPlayer: LocalPlayerState | null;
  remotePlayers: Record<string, RemotePlayerRecord>;
  remotePlayerIds: string[];
  /** Raw segment bucket per remote player; only replaced on join, leave, or 12m segment crossing. */
  remoteSegmentBuckets: Record<string, number>;
  chatLog: ChatMessagePayload[];
  senderLastChatAt: Record<string, number>;
  setRoomId: (roomId: string) => void;
  setConnectionStatus: (status: ConnectionStatus) => void;
  setLocalPlayer: (player: SetLocalPlayerInput | null) => void;
  setLocalState: (state: AvatarState, seatId?: string | null) => void;
  upsertRemotePose: (pose: PlayerPosePayload) => void;
  syncPresenceIds: (
    activeIds: string[],
    presencePayloads?: Record<string, Partial<PlayerPosePayload>>
  ) => void;
  removeRemotePlayer: (playerId: string) => void;
  receiveChatMessage: (msg: ChatMessagePayload, now?: number) => boolean;
  clearExpiredBubble: (playerId: string, bubbleId?: string) => void;
  reset: () => void;
}

export const CHAT_LOG_MAX_ITEMS = 50 as const;

const DEFAULT_ROOM_ID = `${ROOM_PREFIX}1`;

function toRawSegmentBucket(z: number): number {
  if (!Number.isFinite(z)) {
    return 0;
  }
  return Math.max(0, Math.floor(-z / SEGMENT_LENGTH));
}

function isValidAvatarState(value: unknown): value is AvatarState {
  return value === 'idle' || value === 'walking' || value === 'sitting';
}

function normalizePose(
  id: string,
  raw: Partial<PlayerPosePayload>,
  fallback?: PlayerPosePayload
): PlayerPosePayload | null {
  const x =
    typeof raw.x === 'number' && Number.isFinite(raw.x)
      ? raw.x
      : fallback?.x ?? 0;
  const y =
    typeof raw.y === 'number' && Number.isFinite(raw.y)
      ? raw.y
      : fallback?.y ?? STANDING_EYE_HEIGHT;
  const z =
    typeof raw.z === 'number' && Number.isFinite(raw.z)
      ? raw.z
      : fallback?.z ?? 4;
  const yaw =
    typeof raw.yaw === 'number' && Number.isFinite(raw.yaw)
      ? raw.yaw
      : fallback?.yaw ?? 0;

  if (!id.trim()) {
    return null;
  }

  return {
    id,
    nickname: sanitizeNickname(
      typeof raw.nickname === 'string' ? raw.nickname : fallback?.nickname ?? '',
      'Tamu'
    ),
    avatarPreset:
      typeof raw.avatarPreset === 'string' && raw.avatarPreset.trim().length > 0
        ? raw.avatarPreset.trim().slice(0, 32)
        : fallback?.avatarPreset ?? 'cyan',
    x,
    y,
    z,
    yaw,
    state: isValidAvatarState(raw.state) ? raw.state : fallback?.state ?? 'idle',
    seatId:
      raw.seatId !== undefined
        ? raw.seatId ?? null
        : fallback?.seatId ?? null,
    sentAt:
      typeof raw.sentAt === 'number' && Number.isFinite(raw.sentAt)
        ? raw.sentAt
        : fallback?.sentAt ?? Date.now(),
  };
}

export const useMultiplayerStore = create<MultiplayerStoreState>((set, get) => ({
  roomId: DEFAULT_ROOM_ID,
  connectionStatus: 'disconnected',
  localPlayer: null,
  remotePlayers: {},
  remotePlayerIds: [],
  remoteSegmentBuckets: {},
  chatLog: [],
  senderLastChatAt: {},

  setRoomId: (roomId) => {
    set({ roomId });
  },

  setConnectionStatus: (connectionStatus) => {
    set({ connectionStatus });
  },

  setLocalPlayer: (player) => {
    if (!player) {
      set({ localPlayer: null });
      return;
    }
    const existing = get().localPlayer;
    const isSamePlayer = existing?.id === player.id;
    set({
      localPlayer: {
        id: player.id,
        nickname: sanitizeNickname(player.nickname, 'Tamu'),
        avatarPreset: player.avatarPreset || 'cyan',
        state: player.state ?? (isSamePlayer ? existing.state : 'idle'),
        seatId:
          player.seatId !== undefined
            ? player.seatId
            : isSamePlayer
              ? existing.seatId
              : null,
        activeBubble: isSamePlayer ? existing.activeBubble : null,
        lastChatAt: isSamePlayer ? existing.lastChatAt : null,
      },
    });
  },

  setLocalState: (nextState, seatId) => {
    const current = get().localPlayer;
    if (!current) {
      return;
    }
    const resolvedSeatId =
      nextState === 'sitting'
        ? seatId ?? current.seatId
        : seatId !== undefined
          ? seatId
          : null;

    if (current.state === nextState && current.seatId === resolvedSeatId) {
      return;
    }

    set({
      localPlayer: {
        ...current,
        state: nextState,
        seatId: resolvedSeatId,
      },
    });
  },

  upsertRemotePose: (pose) => {
    const state = get();
    if (!pose || typeof pose.id !== 'string' || !pose.id.trim()) {
      return;
    }
    if (state.localPlayer && pose.id === state.localPlayer.id) {
      return;
    }
    if (
      !Number.isFinite(pose.x) ||
      !Number.isFinite(pose.y) ||
      !Number.isFinite(pose.z) ||
      !Number.isFinite(pose.yaw)
    ) {
      return;
    }

    const existing = state.remotePlayers[pose.id];
    const normalized = normalizePose(pose.id, pose, existing?.pose);
    if (!normalized) {
      return;
    }

    const nextBucket = toRawSegmentBucket(normalized.z);
    const prevBucket = state.remoteSegmentBuckets[pose.id];

    const nextRecord: RemotePlayerRecord = existing
      ? {
          ...existing,
          pose: normalized,
        }
      : {
          pose: normalized,
          activeBubble: null,
          lastChatAt: state.senderLastChatAt[pose.id] ?? null,
        };

    const nextIds = existing
      ? state.remotePlayerIds
      : [...state.remotePlayerIds, pose.id];
    const nextBuckets =
      prevBucket === nextBucket
        ? state.remoteSegmentBuckets
        : { ...state.remoteSegmentBuckets, [pose.id]: nextBucket };

    set({
      remotePlayers: {
        ...state.remotePlayers,
        [pose.id]: nextRecord,
      },
      remotePlayerIds: nextIds,
      remoteSegmentBuckets: nextBuckets,
    });
  },

  syncPresenceIds: (activeIds, presencePayloads) => {
    const state = get();
    const localId = state.localPlayer?.id ?? null;
    const activeSet = new Set(
      activeIds.filter((id) => typeof id === 'string' && id.trim().length > 0 && id !== localId)
    );

    const nextRemote: Record<string, RemotePlayerRecord> = {};
    const nextBuckets: Record<string, number> = {};
    const nextSenderLastChat: Record<string, number> = {};

    for (const [id, record] of Object.entries(state.remotePlayers)) {
      if (!activeSet.has(id)) {
        continue;
      }
      const presencePatch = presencePayloads?.[id];
      const mergedPose = presencePatch
        ? normalizePose(id, presencePatch, record.pose) ?? record.pose
        : record.pose;
      nextRemote[id] =
        mergedPose === record.pose ? record : { ...record, pose: mergedPose };
      nextBuckets[id] = toRawSegmentBucket(mergedPose.z);
      if (state.senderLastChatAt[id] !== undefined) {
        nextSenderLastChat[id] = state.senderLastChatAt[id];
      }
    }

    if (presencePayloads) {
      for (const id of activeSet) {
        if (nextRemote[id]) {
          continue;
        }
        const payload = presencePayloads[id];
        if (!payload) {
          continue;
        }
        const normalized = normalizePose(id, payload);
        if (!normalized) {
          continue;
        }
        nextRemote[id] = {
          pose: normalized,
          activeBubble: null,
          lastChatAt: state.senderLastChatAt[id] ?? null,
        };
        nextBuckets[id] = toRawSegmentBucket(normalized.z);
        if (state.senderLastChatAt[id] !== undefined) {
          nextSenderLastChat[id] = state.senderLastChatAt[id];
        }
      }
    }

    if (localId && state.senderLastChatAt[localId] !== undefined) {
      nextSenderLastChat[localId] = state.senderLastChatAt[localId];
    }

    set({
      remotePlayers: nextRemote,
      remotePlayerIds: Object.keys(nextRemote),
      remoteSegmentBuckets: nextBuckets,
      senderLastChatAt: nextSenderLastChat,
    });
  },

  removeRemotePlayer: (playerId) => {
    const state = get();
    if (!state.remotePlayers[playerId] && state.senderLastChatAt[playerId] === undefined) {
      return;
    }

    const nextRemote = { ...state.remotePlayers };
    delete nextRemote[playerId];

    const nextBuckets = { ...state.remoteSegmentBuckets };
    delete nextBuckets[playerId];

    const nextSenderLastChat = { ...state.senderLastChatAt };
    delete nextSenderLastChat[playerId];

    set({
      remotePlayers: nextRemote,
      remotePlayerIds: Object.keys(nextRemote),
      remoteSegmentBuckets: nextBuckets,
      senderLastChatAt: nextSenderLastChat,
    });
  },

  receiveChatMessage: (msg, now = Date.now()) => {
    if (!msg || typeof msg.senderId !== 'string' || !msg.senderId.trim()) {
      return false;
    }

    const sanitizedText = sanitizeChatText(msg.text);
    if (!sanitizedText) {
      return false;
    }

    const state = get();
    const isLocal = state.localPlayer?.id === msg.senderId;
    const remoteRecord = state.remotePlayers[msg.senderId];

    const lastSentAt = isLocal
      ? state.localPlayer?.lastChatAt ?? state.senderLastChatAt[msg.senderId] ?? null
      : remoteRecord?.lastChatAt ?? state.senderLastChatAt[msg.senderId] ?? null;

    if (!canSendChat(lastSentAt, now)) {
      return false;
    }

    const sanitizedSenderName = sanitizeNickname(
      msg.senderName || (isLocal ? state.localPlayer?.nickname ?? '' : remoteRecord?.pose.nickname ?? ''),
      'Tamu'
    );

    const messageId =
      typeof msg.id === 'string' && msg.id.trim().length > 0
        ? msg.id.trim()
        : `${msg.senderId}-${now}`;

    const cleanMessage: ChatMessagePayload = {
      id: messageId,
      senderId: msg.senderId,
      senderName: sanitizedSenderName,
      text: sanitizedText,
      sentAt: Number.isFinite(msg.sentAt) ? msg.sentAt : now,
    };

    const nextLog =
      state.chatLog.length >= CHAT_LOG_MAX_ITEMS
        ? [...state.chatLog.slice(-(CHAT_LOG_MAX_ITEMS - 1)), cleanMessage]
        : [...state.chatLog, cleanMessage];

    const nextBubble: ActiveBubble = {
      id: cleanMessage.id,
      text: sanitizedText,
      expiresAt: now + BUBBLE_TTL_MS,
    };

    const nextSenderLastChat = {
      ...state.senderLastChatAt,
      [msg.senderId]: now,
    };

    if (isLocal && state.localPlayer) {
      set({
        chatLog: nextLog,
        senderLastChatAt: nextSenderLastChat,
        localPlayer: {
          ...state.localPlayer,
          activeBubble: nextBubble,
          lastChatAt: now,
        },
      });
      return true;
    }

    if (remoteRecord) {
      set({
        chatLog: nextLog,
        senderLastChatAt: nextSenderLastChat,
        remotePlayers: {
          ...state.remotePlayers,
          [msg.senderId]: {
            ...remoteRecord,
            activeBubble: nextBubble,
            lastChatAt: now,
          },
        },
      });
      return true;
    }

    set({
      chatLog: nextLog,
      senderLastChatAt: nextSenderLastChat,
    });
    return true;
  },

  clearExpiredBubble: (playerId, bubbleId) => {
    const state = get();
    if (state.localPlayer && state.localPlayer.id === playerId) {
      const currentBubble = state.localPlayer.activeBubble;
      if (!currentBubble) {
        return;
      }
      if (bubbleId && currentBubble.id !== bubbleId) {
        return;
      }
      set({
        localPlayer: {
          ...state.localPlayer,
          activeBubble: null,
        },
      });
      return;
    }

    const remote = state.remotePlayers[playerId];
    if (!remote || !remote.activeBubble) {
      return;
    }
    if (bubbleId && remote.activeBubble.id !== bubbleId) {
      return;
    }
    set({
      remotePlayers: {
        ...state.remotePlayers,
        [playerId]: {
          ...remote,
          activeBubble: null,
        },
      },
    });
  },

  reset: () => {
    set({
      roomId: DEFAULT_ROOM_ID,
      connectionStatus: 'disconnected',
      localPlayer: null,
      remotePlayers: {},
      remotePlayerIds: [],
      remoteSegmentBuckets: {},
      chatLog: [],
      senderLastChatAt: {},
    });
  },
}));

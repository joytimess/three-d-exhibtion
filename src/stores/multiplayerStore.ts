import { create } from 'zustand';
import { STANDING_EYE_HEIGHT, SEGMENT_LENGTH } from '@/lib/constants/exhibition';
import { isSeatNodeId, type SeatNodeId } from '@/lib/three/layoutCContract';
import {
  DEFAULT_AVATAR_PRESET_ID,
  resolveAvatarPreset,
} from '@/lib/multiplayer/avatarPresets';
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
  seatId: SeatNodeId | null;
  activeBubble: ActiveBubble | null;
  lastChatAt: number | null;
}

export interface SetLocalPlayerInput {
  id: string;
  nickname: string;
  avatarPreset: string;
  state?: AvatarState;
  seatId?: SeatNodeId | null;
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
  setLocalState: (state: AvatarState, seatId?: SeatNodeId | null) => void;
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
export const CHAT_ID_MAX_LENGTH = 64 as const;

const DEFAULT_ROOM_ID = `${ROOM_PREFIX}1`;

const RESERVED_OBJECT_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'toString',
  'valueOf',
  'hasOwnProperty',
  'isPrototypeOf',
  'propertyIsEnumerable',
  'toLocaleString',
]);

let chatSequenceCounter = 0;

export function isSafePlayerId(id: unknown): id is string {
  if (typeof id !== 'string') {
    return false;
  }
  const trimmed = id.trim();
  if (trimmed.length === 0 || trimmed.length > 128) {
    return false;
  }
  return !RESERVED_OBJECT_KEYS.has(trimmed);
}

function normalizeAvatarPreset(
  raw: unknown,
  fallback: string = DEFAULT_AVATAR_PRESET_ID
): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.length > 0) {
      return resolveAvatarPreset(trimmed).id;
    }
  }
  return resolveAvatarPreset(fallback).id;
}

function buildUniqueChatId(
  rawId: unknown,
  senderId: string,
  now: number,
  existingLog: ChatMessagePayload[]
): string {
  const baseRaw =
    typeof rawId === 'string' && rawId.trim().length > 0
      ? rawId.trim()
      : `${senderId}-${now}`;
  const base = baseRaw.slice(0, CHAT_ID_MAX_LENGTH);

  const hasCollision = existingLog.some((item) => item.id === base);
  if (!hasCollision) {
    return base;
  }

  chatSequenceCounter += 1;
  const suffix = `-${chatSequenceCounter}`;
  return `${base.slice(0, CHAT_ID_MAX_LENGTH - suffix.length)}${suffix}`;
}

function toRawSegmentBucket(z: number): number {
  if (!Number.isFinite(z)) {
    return 0;
  }
  return Math.max(0, Math.floor(-z / SEGMENT_LENGTH));
}

function isValidAvatarState(value: unknown): value is AvatarState {
  return value === 'idle' || value === 'walking' || value === 'sitting';
}

/** Remote seat ids are untrusted: anything outside the 10 contract seats becomes null. */
function sanitizeSeatId(value: unknown): SeatNodeId | null {
  return isSeatNodeId(value) ? value : null;
}

function normalizePose(
  id: string,
  raw: Partial<PlayerPosePayload>,
  fallback?: PlayerPosePayload
): PlayerPosePayload | null {
  if (!isSafePlayerId(id)) {
    return null;
  }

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

  return {
    id,
    nickname: sanitizeNickname(
      typeof raw.nickname === 'string' ? raw.nickname : fallback?.nickname ?? '',
      'Tamu'
    ),
    avatarPreset: normalizeAvatarPreset(
      raw.avatarPreset,
      fallback?.avatarPreset ?? 'cyan'
    ),
    x,
    y,
    z,
    yaw,
    state: isValidAvatarState(raw.state) ? raw.state : fallback?.state ?? 'idle',
    seatId:
      raw.seatId !== undefined
        ? sanitizeSeatId(raw.seatId)
        : fallback?.seatId ?? null,
    sentAt:
      typeof raw.sentAt === 'number' && Number.isFinite(raw.sentAt)
        ? raw.sentAt
        : fallback?.sentAt ?? Date.now(),
  };
}

function mergePresenceMetadataIntoPose(
  existing: PlayerPosePayload,
  presencePatch: Partial<PlayerPosePayload>
): PlayerPosePayload {
  const nextNickname =
    typeof presencePatch.nickname === 'string'
      ? sanitizeNickname(presencePatch.nickname, existing.nickname)
      : existing.nickname;
  const nextPreset =
    typeof presencePatch.avatarPreset === 'string'
      ? normalizeAvatarPreset(presencePatch.avatarPreset, existing.avatarPreset)
      : existing.avatarPreset;
  const nextState = isValidAvatarState(presencePatch.state)
    ? presencePatch.state
    : existing.state;
  const nextSeatId =
    presencePatch.seatId !== undefined
      ? sanitizeSeatId(presencePatch.seatId)
      : nextState === 'sitting'
        ? existing.seatId ?? null
        : null;

  if (
    nextNickname === existing.nickname &&
    nextPreset === existing.avatarPreset &&
    nextState === existing.state &&
    nextSeatId === (existing.seatId ?? null)
  ) {
    return existing;
  }

  return {
    ...existing,
    nickname: nextNickname,
    avatarPreset: nextPreset,
    state: nextState,
    seatId: nextSeatId,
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
        avatarPreset: normalizeAvatarPreset(
          player.avatarPreset,
          DEFAULT_AVATAR_PRESET_ID
        ),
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
    if (!pose || !isSafePlayerId(pose.id)) {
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

    const existing = Object.hasOwn(state.remotePlayers, pose.id)
      ? state.remotePlayers[pose.id]
      : undefined;
    const normalized = normalizePose(pose.id, pose, existing?.pose);
    if (!normalized) {
      return;
    }

    const nextBucket = toRawSegmentBucket(normalized.z);
    const prevBucket = Object.hasOwn(state.remoteSegmentBuckets, pose.id)
      ? state.remoteSegmentBuckets[pose.id]
      : undefined;

    const existingLastChat = Object.hasOwn(state.senderLastChatAt, pose.id)
      ? state.senderLastChatAt[pose.id]
      : null;

    const nextRecord: RemotePlayerRecord = existing
      ? {
          ...existing,
          pose: normalized,
        }
      : {
          pose: normalized,
          activeBubble: null,
          lastChatAt: existingLastChat,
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
      activeIds.filter((id) => isSafePlayerId(id) && id !== localId)
    );

    const nextRemote: Record<string, RemotePlayerRecord> = {};
    const nextBuckets: Record<string, number> = {};
    const nextSenderLastChat: Record<string, number> = {};

    for (const [id, record] of Object.entries(state.remotePlayers)) {
      if (!activeSet.has(id)) {
        continue;
      }
      // Preserve live Broadcast spatial coordinates (x, y, z, yaw) for existing players;
      // only merge metadata (nickname, avatarPreset, state, seatId) from Presence.
      const presencePatch =
        presencePayloads && Object.hasOwn(presencePayloads, id)
          ? presencePayloads[id]
          : undefined;
      const mergedPose = presencePatch
        ? mergePresenceMetadataIntoPose(record.pose, presencePatch)
        : record.pose;
      nextRemote[id] =
        mergedPose === record.pose ? record : { ...record, pose: mergedPose };
      nextBuckets[id] = toRawSegmentBucket(mergedPose.z);
      if (Object.hasOwn(state.senderLastChatAt, id)) {
        nextSenderLastChat[id] = state.senderLastChatAt[id];
      }
    }

    if (presencePayloads) {
      for (const id of activeSet) {
        if (Object.hasOwn(nextRemote, id)) {
          continue;
        }
        if (!Object.hasOwn(presencePayloads, id)) {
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
          lastChatAt: Object.hasOwn(state.senderLastChatAt, id)
            ? state.senderLastChatAt[id]
            : null,
        };
        nextBuckets[id] = toRawSegmentBucket(normalized.z);
        if (Object.hasOwn(state.senderLastChatAt, id)) {
          nextSenderLastChat[id] = state.senderLastChatAt[id];
        }
      }
    }

    if (localId && Object.hasOwn(state.senderLastChatAt, localId)) {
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
    if (!isSafePlayerId(playerId)) {
      return;
    }
    const state = get();
    if (
      !Object.hasOwn(state.remotePlayers, playerId) &&
      !Object.hasOwn(state.senderLastChatAt, playerId)
    ) {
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
    if (!msg || !isSafePlayerId(msg.senderId)) {
      return false;
    }

    const sanitizedText = sanitizeChatText(msg.text);
    if (!sanitizedText) {
      return false;
    }

    const state = get();
    const isLocal = state.localPlayer?.id === msg.senderId;
    const remoteRecord = Object.hasOwn(state.remotePlayers, msg.senderId)
      ? state.remotePlayers[msg.senderId]
      : undefined;
    const storedLastChat = Object.hasOwn(state.senderLastChatAt, msg.senderId)
      ? state.senderLastChatAt[msg.senderId]
      : null;

    const lastSentAt = isLocal
      ? state.localPlayer?.lastChatAt ?? storedLastChat
      : remoteRecord?.lastChatAt ?? storedLastChat;

    if (!canSendChat(lastSentAt, now)) {
      return false;
    }

    const sanitizedSenderName = sanitizeNickname(
      msg.senderName ||
        (isLocal
          ? state.localPlayer?.nickname ?? ''
          : remoteRecord?.pose.nickname ?? ''),
      'Tamu'
    );

    const messageId = buildUniqueChatId(
      msg.id,
      msg.senderId,
      now,
      state.chatLog
    );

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
    if (!isSafePlayerId(playerId)) {
      return;
    }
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

    const remote = Object.hasOwn(state.remotePlayers, playerId)
      ? state.remotePlayers[playerId]
      : undefined;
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

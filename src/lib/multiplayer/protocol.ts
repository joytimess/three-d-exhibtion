import { getCameraSegmentIndex } from '@/lib/three/layout';

export type AvatarState = 'idle' | 'walking' | 'sitting';

export interface PlayerPosePayload {
  id: string;
  nickname: string;
  avatarPreset: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  state: AvatarState;
  seatId?: string | null;
  sentAt: number;
}

export interface ChatMessagePayload {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  sentAt: number;
}

export const ROOM_PREFIX = 'exhibition-room-' as const;
export const ROOM_MAX_PLAYERS = 25 as const;
export const BROADCAST_INTERVAL_MS = 80 as const;
export const CHAT_MAX_LENGTH = 100 as const;
export const CHAT_COOLDOWN_MS = 1800 as const;
export const BUBBLE_TTL_MS = 6000 as const;
export const AVATAR_CULL_MAX_DISTANCE = 2 as const;
export const RECONNECT_BASE_DELAY_MS = 1000 as const;
export const RECONNECT_MAX_DELAY_MS = 16_000 as const;
export const NICKNAME_MAX_LENGTH = 24 as const;

const ROOM_NAME_PATTERN = /^exhibition-room-([1-9]\d*)$/;

export function selectShardRoom(
  roomCounts: Record<string, number>,
  maxPlayers: number = ROOM_MAX_PLAYERS
): string {
  const effectiveMax = Number.isFinite(maxPlayers)
    ? Math.max(1, Math.floor(maxPlayers))
    : ROOM_MAX_PLAYERS;

  const numberedRooms = new Map<number, number>();
  for (const [roomName, rawCount] of Object.entries(roomCounts)) {
    const match = ROOM_NAME_PATTERN.exec(roomName);
    if (!match) {
      continue;
    }
    const index = Number.parseInt(match[1], 10);
    const count =
      Number.isFinite(rawCount) && rawCount > 0 ? Math.floor(rawCount) : 0;
    numberedRooms.set(index, count);
  }

  let candidateIndex = 1;
  while (true) {
    const count = numberedRooms.get(candidateIndex);
    if (count === undefined || count < effectiveMax) {
      return `${ROOM_PREFIX}${candidateIndex}`;
    }
    candidateIndex += 1;
  }
}

export function shouldBroadcastPose(lastSentAt: number, now: number): boolean {
  if (!Number.isFinite(now)) {
    return false;
  }
  if (!Number.isFinite(lastSentAt) || lastSentAt <= 0) {
    return true;
  }
  if (now < lastSentAt) {
    return false;
  }
  return now - lastSentAt >= BROADCAST_INTERVAL_MS;
}

function truncateSafeCodeUnits(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  let result = '';
  for (const ch of text) {
    if (result.length + ch.length > maxLength) {
      break;
    }
    result += ch;
  }
  return result;
}

export function sanitizeChatText(raw: string): string {
  if (typeof raw !== 'string') {
    return '';
  }

  let cleaned = raw;
  let previous = '';
  while (cleaned !== previous) {
    previous = cleaned;
    cleaned = cleaned.replace(
      /(?:<[a-zA-Z][^<>]*)?<script\b[^<>]*>[\s\S]*?<\/script\s*>/gi,
      ''
    );
    cleaned = cleaned.replace(
      /(?:<[a-zA-Z][^<>]*)?<style\b[^<>]*>[\s\S]*?<\/style\s*>/gi,
      ''
    );
    cleaned = cleaned.replace(/<[^<>]*>/g, '');
  }

  cleaned = cleaned
    .replace(/<\/?[a-zA-Z][^>]*$/g, '')
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return truncateSafeCodeUnits(cleaned, CHAT_MAX_LENGTH);
}

export function sanitizeNickname(
  raw: string,
  fallback: string = 'Tamu'
): string {
  const cleaned = truncateSafeCodeUnits(
    sanitizeChatText(raw),
    NICKNAME_MAX_LENGTH
  ).trim();
  return cleaned.length > 0 ? cleaned : fallback;
}

export function canSendChat(lastSentAt: number | null, now: number): boolean {
  if (!Number.isFinite(now)) {
    return false;
  }
  if (lastSentAt === null || !Number.isFinite(lastSentAt)) {
    return true;
  }
  if (now < lastSentAt) {
    return false;
  }
  return now - lastSentAt >= CHAT_COOLDOWN_MS;
}

export function isAvatarWithinProximity(
  avatarZ: number,
  cameraSegment: number,
  segmentCount: number
): boolean {
  if (!Number.isFinite(avatarZ) || !Number.isFinite(cameraSegment)) {
    return false;
  }
  const safeSegments = Number.isFinite(segmentCount)
    ? Math.max(1, Math.floor(segmentCount))
    : 1;
  const clampedCamSeg = Math.min(
    safeSegments - 1,
    Math.max(0, Math.floor(cameraSegment))
  );
  const avatarSegment = getCameraSegmentIndex(avatarZ, safeSegments);
  return Math.abs(avatarSegment - clampedCamSeg) <= AVATAR_CULL_MAX_DISTANCE;
}

export function computeReconnectDelayMs(attempt: number): number {
  const safeAttempt = Number.isFinite(attempt)
    ? Math.max(0, Math.floor(attempt))
    : 0;
  const exponent = Math.min(safeAttempt, 10);
  return Math.min(
    RECONNECT_MAX_DELAY_MS,
    RECONNECT_BASE_DELAY_MS * Math.pow(2, exponent)
  );
}

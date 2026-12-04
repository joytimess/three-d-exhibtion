import { describe, expect, it } from 'vitest';
import {
  AVATAR_CULL_MAX_DISTANCE,
  BROADCAST_INTERVAL_MS,
  BUBBLE_TTL_MS,
  CHAT_COOLDOWN_MS,
  CHAT_MAX_LENGTH,
  ROOM_MAX_PLAYERS,
  canSendChat,
  computeReconnectDelayMs,
  isAvatarWithinProximity,
  sanitizeChatText,
  selectShardRoom,
  shouldBroadcastPose,
} from '@/lib/multiplayer/protocol';

describe('Task 1: Multiplayer Protocol, Room Sharding, Chat Sanitization & Proximity', () => {
  describe('protocol constants', () => {
    it('exports expected Phase 3 limits within PRD bounds', () => {
      expect(ROOM_MAX_PLAYERS).toBe(25);
      expect(BROADCAST_INTERVAL_MS).toBe(80);
      expect(CHAT_MAX_LENGTH).toBe(100);
      expect(CHAT_COOLDOWN_MS).toBe(1800);
      expect(BUBBLE_TTL_MS).toBe(6000);
      expect(AVATAR_CULL_MAX_DISTANCE).toBe(2);
    });
  });

  describe('selectShardRoom', () => {
    it('selects the first room with available capacity below maxPlayers', () => {
      expect(
        selectShardRoom({ 'exhibition-room-1': 25, 'exhibition-room-2': 12 }, 25)
      ).toBe('exhibition-room-2');
    });

    it('creates the next numbered shard when all existing rooms are at capacity', () => {
      expect(
        selectShardRoom({ 'exhibition-room-1': 25, 'exhibition-room-2': 25 }, 25)
      ).toBe('exhibition-room-3');
    });

    it('defaults to exhibition-room-1 when no rooms exist yet', () => {
      expect(selectShardRoom({})).toBe('exhibition-room-1');
    });

    it('does not exceed capacity even when a room is over-reported above maxPlayers', () => {
      expect(
        selectShardRoom({ 'exhibition-room-1': 30, 'exhibition-room-2': 26 }, 25)
      ).toBe('exhibition-room-3');
    });

    it('ignores non-exhibition keys and fills the lowest open numbered room if gaps exist', () => {
      expect(
        selectShardRoom(
          { 'other-channel': 2, 'exhibition-room-1': 25, 'exhibition-room-3': 25 },
          25
        )
      ).toBe('exhibition-room-2');
    });
  });

  describe('shouldBroadcastPose', () => {
    it('throttles broadcasts faster than 80ms (~12.5 Hz)', () => {
      expect(shouldBroadcastPose(1000, 1050)).toBe(false);
      expect(shouldBroadcastPose(1000, 1079)).toBe(false);
      expect(shouldBroadcastPose(1000, 1080)).toBe(true);
      expect(shouldBroadcastPose(1000, 1120)).toBe(true);
    });

    it('allows initial broadcast when lastSentAt is 0 and rejects backward clock skew', () => {
      expect(shouldBroadcastPose(0, 1000)).toBe(true);
      expect(shouldBroadcastPose(1000, 999)).toBe(false);
    });
  });

  describe('sanitizeChatText', () => {
    it('strips HTML tags and script payloads without leaving executable markup', () => {
      expect(
        sanitizeChatText('<img src=x onerror=alert(1)>Halo dunia!')
      ).toBe('Halo dunia!');
      expect(
        sanitizeChatText('<script>alert("xss")</script>Selamat datang')
      ).toBe('Selamat datang');
      expect(
        sanitizeChatText('<scr<script>ipt>evil()</script>Karya keren!')
      ).toBe('Karya keren!');
    });

    it('truncates long messages to at most 100 characters and normalizes control chars', () => {
      const longText = `  ${'A'.repeat(140)}\n\t\r  `;
      const sanitized = sanitizeChatText(longText);
      expect(sanitized.length).toBe(100);
      expect(sanitized).toBe('A'.repeat(100));
    });

    it('returns empty string for markup-only or whitespace-only inputs', () => {
      expect(sanitizeChatText('   \n\t  ')).toBe('');
      expect(sanitizeChatText('<script>alert(1)</script>')).toBe('');
      expect(sanitizeChatText('<img src=x onerror=alert(1)')).toBe('');
    });
  });

  describe('canSendChat', () => {
    it('enforces 1800ms cooldown per sender', () => {
      expect(canSendChat(null, 1000)).toBe(true);
      expect(canSendChat(1000, 2500)).toBe(false);
      expect(canSendChat(1000, 2799)).toBe(false);
      expect(canSendChat(1000, 2800)).toBe(true);
      expect(canSendChat(1000, 900)).toBe(false);
    });
  });

  describe('isAvatarWithinProximity', () => {
    it('renders avatars at distance d <= 2 segments and culls d >= 3 segments', () => {
      expect(isAvatarWithinProximity(-25, 0, 5)).toBe(true);
      expect(isAvatarWithinProximity(-37, 0, 5)).toBe(false);
      expect(isAvatarWithinProximity(-37, 2, 5)).toBe(true);
      expect(isAvatarWithinProximity(4, 2, 5)).toBe(true);
      expect(isAvatarWithinProximity(4, 3, 5)).toBe(false);
    });

    it('returns false for non-finite coordinates', () => {
      expect(isAvatarWithinProximity(Number.NaN, 0, 5)).toBe(false);
    });
  });

  describe('computeReconnectDelayMs', () => {
    it('computes exponential backoff starting at 1000ms and capped at 16000ms', () => {
      expect(computeReconnectDelayMs(0)).toBe(1000);
      expect(computeReconnectDelayMs(1)).toBe(2000);
      expect(computeReconnectDelayMs(2)).toBe(4000);
      expect(computeReconnectDelayMs(3)).toBe(8000);
      expect(computeReconnectDelayMs(4)).toBe(16000);
      expect(computeReconnectDelayMs(10)).toBe(16000);
      expect(computeReconnectDelayMs(-3)).toBe(1000);
    });
  });
});

import React from 'react';
import * as THREE from 'three';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { THEME_HEX } from '@/lib/constants/theme';
import {
  BUBBLE_THEME,
  createBubbleCanvasTexture,
  wrapBubbleLines,
} from '@/lib/three/bubbleTexture';
import { ChatBubble3D } from '@/components/three/ChatBubble3D';
import { ChatHud2D } from '@/components/exhibition/ChatHud2D';
import { useMultiplayerStore } from '@/stores/multiplayerStore';

describe('Task 5: 3D Billboard Bubble Chat (CanvasTexture + Auto-Dispose) & 2D Chat HUD', () => {
  const fillTextMock = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(10_000));
    fillTextMock.mockReset();

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      (() =>
        ({
          clearRect: vi.fn(),
          beginPath: vi.fn(),
          moveTo: vi.fn(),
          lineTo: vi.fn(),
          quadraticCurveTo: vi.fn(),
          closePath: vi.fn(),
          fill: vi.fn(),
          stroke: vi.fn(),
          fillText: fillTextMock,
          fillStyle: '',
          strokeStyle: '',
          lineWidth: 1,
          font: '',
          textBaseline: 'top',
        }) as unknown as CanvasRenderingContext2D) as never
    );

    useMultiplayerStore.getState().reset();
    useMultiplayerStore.getState().setLocalPlayer({
      id: 'local-1',
      nickname: 'Alice',
      avatarPreset: 'cyan',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    useMultiplayerStore.getState().reset();
    vi.restoreAllMocks();
  });

  describe('wrapBubbleLines & createBubbleCanvasTexture', () => {
    it('wraps a 100-character message into bounded lines without overflow', () => {
      const msg100 =
        'Pameran tiga dimensi ini menampilkan alat animasi optik klasik yang bisa diputar secara interaktif!!';
      expect(msg100.length).toBe(100);

      const lines = wrapBubbleLines(msg100, 24);
      expect(lines.length).toBeGreaterThanOrEqual(4);
      for (const line of lines) {
        expect(line.length).toBeLessThanOrEqual(24);
      }

      // Also breaks a single continuous 60-char word safely
      const unbroken = wrapBubbleLines('A'.repeat(60), 20);
      expect(unbroken).toEqual(['A'.repeat(20), 'A'.repeat(20), 'A'.repeat(20)]);
    });

    it('creates a CanvasTexture with valid positive aspect ratio and draws sanitized plain text via fillText', () => {
      const { texture, aspect } = createBubbleCanvasTexture(
        '<b>Alice</b>',
        '<script>alert(1)</script>Halo pameran!'
      );
      expect(texture).toBeInstanceOf(THREE.CanvasTexture);
      expect(aspect).toBeGreaterThan(0);
      expect(fillTextMock).toHaveBeenCalledWith('Alice', expect.any(Number), expect.any(Number));
      expect(fillTextMock).toHaveBeenCalledWith('Halo pameran!', expect.any(Number), expect.any(Number));
      texture.dispose();
    });

    it('uses Editorial Light Gallery 60-30-10 palette and compacts width for short messages', () => {
      expect(BUBBLE_THEME.surface).toBe(THEME_HEX.surface);
      expect(BUBBLE_THEME.headerBg).toBe(THEME_HEX.canvas);
      expect(BUBBLE_THEME.border).toBe(THEME_HEX.ink);
      expect(BUBBLE_THEME.accent).toBe(THEME_HEX.accent);
      expect(BUBBLE_THEME.bodyInk).toBe(THEME_HEX.ink);

      const shortBubble = createBubbleCanvasTexture('Tamu', 'bro');
      const longBubble = createBubbleCanvasTexture(
        'Pengunjung',
        'Karya animasi optik ini keren sekali!'
      );
      expect(shortBubble.width).toBeLessThan(longBubble.width);
      expect(shortBubble.height).toBeLessThan(longBubble.height);
      shortBubble.texture.dispose();
      longBubble.texture.dispose();
    });
  });

  describe('ChatBubble3D GPU dispose lifecycle', () => {
    it('disposes Message A texture and material immediately when overwritten by Message B, and disposes Message B after 6000ms TTL', () => {
      const consoleErrorSpy = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {});
      const texDisposeSpy = vi.spyOn(THREE.Texture.prototype, 'dispose');
      const matDisposeSpy = vi.spyOn(THREE.Material.prototype, 'dispose');

      const onExpired = vi.fn();

      const { rerender, unmount } = render(
        React.createElement(ChatBubble3D, {
          senderName: 'Bob',
          bubble: { id: 'msg-a', text: 'Pesan A pertama', expiresAt: 16_000 },
          onExpired,
        })
      );

      expect(texDisposeSpy).not.toHaveBeenCalled();
      expect(matDisposeSpy).not.toHaveBeenCalled();

      // Overwrite with Message B at t = 2000ms before Message A's 6000ms timer expires
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      rerender(
        React.createElement(ChatBubble3D, {
          senderName: 'Bob',
          bubble: { id: 'msg-b', text: 'Pesan B menimpa', expiresAt: 18_000 },
          onExpired,
        })
      );

      // Message A resources must be disposed immediately on overwrite
      expect(texDisposeSpy).toHaveBeenCalledTimes(1);
      expect(matDisposeSpy).toHaveBeenCalledTimes(1);
      expect(onExpired).not.toHaveBeenCalled();

      // Advance 6000ms -> Message B expires, triggers onExpired, and disposes its texture + material
      act(() => {
        vi.advanceTimersByTime(6000);
      });

      expect(onExpired).toHaveBeenCalledTimes(1);
      expect(texDisposeSpy).toHaveBeenCalledTimes(2);
      expect(matDisposeSpy).toHaveBeenCalledTimes(2);

      // Unmounting after expiry does not double-dispose
      unmount();
      expect(texDisposeSpy).toHaveBeenCalledTimes(2);
      expect(matDisposeSpy).toHaveBeenCalledTimes(2);

      consoleErrorSpy.mockRestore();
    });
  });

  describe('ChatHud2D', () => {
    it('enforces 100-char limit, 1800ms cooldown, displays Chat Log 2D, and shows Berdiri button when sitting', () => {
      const onSendChat = vi.fn((text: string) => {
        return useMultiplayerStore.getState().receiveChatMessage(
          {
            id: `local-${Date.now()}`,
            senderId: 'local-1',
            senderName: 'Alice',
            text,
            sentAt: Date.now(),
          },
          Date.now()
        );
      });
      const onStandUp = vi.fn();

      render(
        React.createElement(ChatHud2D, {
          onSendChat,
          onStandUp,
          defaultCollapsed: false,
        })
      );

      // Berdiri button hidden while standing
      expect(screen.queryByRole('button', { name: /berdiri/i })).toBeNull();

      const input = screen.getByPlaceholderText(/tulis pesan/i) as HTMLInputElement;
      const sendBtn = screen.getByRole('button', { name: /kirim/i }) as HTMLButtonElement;

      expect(input.maxLength).toBe(100);

      // Send a message
      fireEvent.change(input, { target: { value: 'Halo dari pengunjung!' } });
      fireEvent.submit(input.closest('form')!);

      expect(onSendChat).toHaveBeenCalledTimes(1);
      expect(onSendChat).toHaveBeenCalledWith('Halo dari pengunjung!');
      expect(screen.getByText('Halo dari pengunjung!')).toBeTruthy();

      // Button disabled during 1800ms cooldown
      expect(sendBtn.disabled).toBe(true);

      act(() => {
        vi.advanceTimersByTime(1799);
      });
      expect(sendBtn.disabled).toBe(true);

      act(() => {
        vi.advanceTimersByTime(1);
      });
      // After 1800ms cooldown finishes, typing a message re-enables send
      fireEvent.change(input, { target: { value: 'Pesan kedua' } });
      expect(sendBtn.disabled).toBe(false);

      // Sitting state displays "Berdiri" button and invokes onStandUp
      act(() => {
        useMultiplayerStore.getState().setLocalState('sitting', 'Seat_Lounge_01');
      });

      const standBtn = screen.getByRole('button', { name: /berdiri/i });
      fireEvent.click(standBtn);
      expect(onStandUp).toHaveBeenCalledTimes(1);
    });
  });
});

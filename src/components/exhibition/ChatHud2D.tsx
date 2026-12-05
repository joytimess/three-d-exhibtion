'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  CHAT_COOLDOWN_MS,
  CHAT_MAX_LENGTH,
} from '@/lib/multiplayer/protocol';
import { useMultiplayerStore } from '@/stores/multiplayerStore';

export interface ChatHud2DProps {
  onSendChat: (text: string) => boolean;
  onStandUp?: () => void;
}

const STATUS_LABELS: Record<string, { label: string; dotClass: string }> = {
  connected: { label: 'Terhubung', dotClass: 'bg-success' },
  connecting: { label: 'Menghubungkan...', dotClass: 'bg-warning' },
  reconnecting: { label: 'Menyambung ulang...', dotClass: 'bg-warning' },
  disconnected: { label: 'Offline', dotClass: 'bg-ink-soft/40' },
};

export function ChatHud2D({
  onSendChat,
  onStandUp,
}: ChatHud2DProps): React.JSX.Element {
  const roomId = useMultiplayerStore((s) => s.roomId);
  const connectionStatus = useMultiplayerStore((s) => s.connectionStatus);
  const localPlayer = useMultiplayerStore((s) => s.localPlayer);
  const remotePlayerIds = useMultiplayerStore((s) => s.remotePlayerIds);
  const chatLog = useMultiplayerStore((s) => s.chatLog);

  const [draft, setDraft] = useState('');
  const [isCoolingDown, setIsCoolingDown] = useState(false);
  const [isLogOpen, setIsLogOpen] = useState(true);
  const cooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const logEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      if (cooldownTimerRef.current !== null) {
        clearTimeout(cooldownTimerRef.current);
        cooldownTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (isLogOpen && logEndRef.current && typeof logEndRef.current.scrollIntoView === 'function') {
      logEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [chatLog.length, isLogOpen]);

  const playerCount = remotePlayerIds.length + (localPlayer ? 1 : 0);
  const isSitting = localPlayer?.state === 'sitting';
  const statusInfo =
    STATUS_LABELS[connectionStatus] ?? STATUS_LABELS.disconnected;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isCoolingDown) {
      return;
    }

    const trimmed = draft.trim();
    if (!trimmed) {
      return;
    }

    const sent = onSendChat(trimmed);
    if (!sent) {
      return;
    }

    setDraft('');
    setIsCoolingDown(true);

    if (cooldownTimerRef.current !== null) {
      clearTimeout(cooldownTimerRef.current);
    }
    cooldownTimerRef.current = setTimeout(() => {
      cooldownTimerRef.current = null;
      setIsCoolingDown(false);
    }, CHAT_COOLDOWN_MS);
  };

  return (
    <aside
      aria-label="Multiplayer & Chat HUD"
      className="pointer-events-none fixed bottom-14 left-4 z-20 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
    >
      {/* Stand-up button when seated on Seat_XX */}
      {isSitting && (
        <div className="pointer-events-auto flex items-center justify-between rounded-xl border border-line bg-surface/95 px-3 py-2 shadow-sm backdrop-blur-md">
          <span className="text-xs font-medium text-ink">
            Duduk di {localPlayer?.seatId ?? 'Sofa'}
          </span>
          <button
            type="button"
            onClick={onStandUp}
            className="rounded-lg bg-ink px-3 py-1 text-xs font-semibold text-canvas transition hover:bg-ink-soft"
          >
            Berdiri
          </button>
        </div>
      )}

      {/* Room & Online Presence Pill */}
      <div className="pointer-events-auto flex items-center justify-between rounded-xl border border-line bg-surface/95 px-3 py-1.5 text-xs text-ink-soft shadow-sm backdrop-blur-md">
        <div className="flex items-center gap-2">
          <span
            className={`inline-block h-2 w-2 rounded-full ${statusInfo.dotClass}`}
            aria-hidden="true"
          />
          <span className="font-mono font-semibold text-ink">{roomId}</span>
          <span className="text-line">•</span>
          <span>{playerCount} pemain</span>
        </div>
        <button
          type="button"
          onClick={() => setIsLogOpen((prev) => !prev)}
          className="font-mono text-[11px] font-bold text-ink underline-offset-2 hover:underline"
        >
          {isLogOpen ? 'Sembunyikan' : 'Chat Log'}
        </button>
      </div>

      {/* 2D Chat Log & Input */}
      {isLogOpen && (
        <div className="pointer-events-auto flex flex-col gap-2 rounded-xl border border-line bg-surface/95 p-3 shadow-lg backdrop-blur-md">
          <div
            role="log"
            aria-live="polite"
            className="flex max-h-40 flex-col gap-1.5 overflow-y-auto pr-1 text-xs"
          >
            {chatLog.length === 0 ? (
              <p className="text-ink-soft/70">
                Belum ada pesan. Sapa pengunjung lain di galeri!
              </p>
            ) : (
              chatLog.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg bg-muted px-2.5 py-1.5 leading-snug text-ink"
                >
                  <span className="font-semibold text-ink">
                    {item.senderName}:{' '}
                  </span>
                  <span className="break-words text-ink-soft">{item.text}</span>
                </div>
              ))
            )}
            <div ref={logEndRef} />
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-1.5">
            <div className="flex gap-1.5">
              <input
                type="text"
                value={draft}
                maxLength={CHAT_MAX_LENGTH}
                onChange={(e) =>
                  setDraft(e.target.value.slice(0, CHAT_MAX_LENGTH))
                }
                placeholder="Tulis pesan bubble chat..."
                aria-label="Tulis pesan chat"
                className="min-w-0 flex-1 rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-soft/50 focus:border-ink focus:outline-none"
              />
              <button
                type="submit"
                disabled={isCoolingDown || draft.trim().length === 0}
                className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-canvas transition hover:bg-ink-soft disabled:cursor-not-allowed disabled:bg-muted disabled:text-ink-soft/50"
              >
                {isCoolingDown ? 'Tunggu...' : 'Kirim'}
              </button>
            </div>
            <div className="flex items-center justify-between font-mono text-[11px] text-ink-soft">
              <span>{statusInfo.label}</span>
              <span>
                {draft.length}/{CHAT_MAX_LENGTH}
              </span>
            </div>
          </form>
        </div>
      )}
    </aside>
  );
}

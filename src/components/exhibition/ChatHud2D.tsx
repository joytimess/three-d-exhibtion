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
  defaultCollapsed?: boolean;
}

const STATUS_LABELS: Record<string, { label: string; dotClass: string }> = {
  connected: { label: 'Terhubung', dotClass: 'bg-success' },
  connecting: { label: 'Menghubungkan...', dotClass: 'bg-warning' },
  reconnecting: { label: 'Menyambung ulang...', dotClass: 'bg-warning' },
  disconnected: { label: 'Offline', dotClass: 'bg-ink-soft/40' },
};

function formatSeatLabel(seatId: string | null | undefined): string {
  if (!seatId) return 'Kursi Galeri';
  if (seatId.startsWith('Seat_Lounge_')) return 'Sofa Lounge';
  if (seatId.startsWith('Seat_Courtyard_')) return 'Bangku Courtyard';
  if (seatId.startsWith('Seat_Bench_')) return 'Bangku Galeri';
  return seatId;
}

export function ChatHud2D({
  onSendChat,
  onStandUp,
  defaultCollapsed = true,
}: ChatHud2DProps): React.JSX.Element {
  const roomId = useMultiplayerStore((s) => s.roomId);
  const connectionStatus = useMultiplayerStore((s) => s.connectionStatus);
  const localPlayer = useMultiplayerStore((s) => s.localPlayer);
  const remotePlayerIds = useMultiplayerStore((s) => s.remotePlayerIds);
  const chatLog = useMultiplayerStore((s) => s.chatLog);

  const [draft, setDraft] = useState('');
  const [isCoolingDown, setIsCoolingDown] = useState(false);
  const [isExpanded, setIsExpanded] = useState(!defaultCollapsed);
  const [seenCount, setSeenCount] = useState(chatLog.length);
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
    if (isExpanded) {
      setSeenCount(chatLog.length);
      if (
        logEndRef.current &&
        typeof logEndRef.current.scrollIntoView === 'function'
      ) {
        logEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }
    }
  }, [chatLog.length, isExpanded]);

  const unreadCount = isExpanded ? 0 : Math.max(0, chatLog.length - seenCount);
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
      className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 right-4 z-20 flex flex-col items-start gap-2 sm:right-auto sm:w-80"
    >
      {/* Stand-up button when seated on Seat_XX */}
      {isSitting && (
        <div className="pointer-events-auto flex w-full items-center justify-between rounded-xl border border-ink/20 bg-surface/95 px-3.5 py-2.5 shadow-md backdrop-blur-md">
          <div className="flex items-center gap-2">
            <span
              className="h-2 w-2 shrink-0 rounded-full bg-accent ring-1 ring-ink/30"
              aria-hidden="true"
            />
            <span className="text-xs font-semibold text-ink">
              Duduk di {formatSeatLabel(localPlayer?.seatId)}
            </span>
          </div>
          <button
            type="button"
            onClick={onStandUp}
            className="min-h-[36px] rounded-lg border border-ink/15 bg-accent px-3.5 py-1 text-xs font-bold text-ink transition hover:bg-accent-hover"
          >
            Berdiri
          </button>
        </div>
      )}

      {!isExpanded ? (
        <button
          type="button"
          onClick={() => setIsExpanded(true)}
          className="pointer-events-auto inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line bg-surface/95 px-4 py-2 text-xs font-semibold text-ink shadow-md backdrop-blur-md transition hover:border-ink"
        >
          <span
            className={`inline-block h-2 w-2 rounded-full ${statusInfo.dotClass}`}
            aria-hidden="true"
          />
          <span>Chat</span>
          <span className="font-mono text-[11px] text-ink-soft">
            ({playerCount})
          </span>
          {unreadCount > 0 && (
            <span className="rounded-full bg-accent px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink">
              {unreadCount}
            </span>
          )}
        </button>
      ) : (
        <div className="pointer-events-auto flex w-full flex-col gap-2 rounded-xl border border-line bg-surface/95 p-3 shadow-lg backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-line pb-2 text-xs text-ink-soft">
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
              onClick={() => setIsExpanded(false)}
              className="font-mono text-[11px] font-bold text-ink underline-offset-2 hover:underline"
            >
              Sembunyikan
            </button>
          </div>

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
                  className="rounded-xl border border-line bg-canvas px-3 py-2 leading-snug text-ink"
                >
                  <div className="mb-0.5 flex items-center gap-1.5">
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent ring-1 ring-ink/30"
                      aria-hidden="true"
                    />
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                      {item.senderName}
                    </span>
                  </div>
                  <p className="break-words text-xs font-medium text-ink">
                    {item.text}
                  </p>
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
                className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-soft/50 focus:border-ink focus:outline-none"
              />
              <button
                type="submit"
                disabled={isCoolingDown || draft.trim().length === 0}
                className="min-h-[40px] rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-canvas transition hover:bg-ink-soft disabled:cursor-not-allowed disabled:bg-muted disabled:text-ink-soft/50"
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

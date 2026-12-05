'use client';

import React, { useEffect, useState } from 'react';

export const HINT_TOAST_MS = 4000 as const;
const HINT_SESSION_KEY = 'exhibition_hint_seen';

export interface HintToastProps {
  message: string;
  durationMs?: number;
}

function readHintSeen(): boolean {
  try {
    return window.sessionStorage.getItem(HINT_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function markHintSeen(): void {
  try {
    window.sessionStorage.setItem(HINT_SESSION_KEY, '1');
  } catch {
    // Ignore storage access errors
  }
}

export function HintToast({
  message,
  durationMs = HINT_TOAST_MS,
}: HintToastProps): React.JSX.Element | null {
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return !readHintSeen();
  });

  useEffect(() => {
    if (!visible) return;
    markHintSeen();
    const timer = setTimeout(() => {
      setVisible(false);
    }, durationMs);
    return () => clearTimeout(timer);
  }, [visible, durationMs]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed left-1/2 top-16 z-30 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-full border border-line bg-surface/95 px-4 py-1.5 text-center text-xs font-medium text-ink shadow-md backdrop-blur-md"
    >
      {message}
    </div>
  );
}

'use client';

import { useEffect } from 'react';
import { useNoticeStore } from '@/stores/noticeStore';

export const NOTICE_HIDE_MS = 3000;

/** Short feedback for seat and path messages (plan-02 Task 9). Hides itself after 3 s. */
export function NoticeToast() {
  const notice = useNoticeStore((s) => s.notice);

  useEffect(() => {
    if (!notice) return;
    const id = notice.id;
    const timer = window.setTimeout(() => {
      useNoticeStore.getState().clearNotice(id);
    }, NOTICE_HIDE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  if (!notice) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-black/75 px-4 py-2 text-sm text-white shadow-lg"
    >
      {notice.text}
    </div>
  );
}

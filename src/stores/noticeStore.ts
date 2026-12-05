import { create } from 'zustand';

export interface Notice {
  id: number;
  text: string;
}

export interface NoticeStore {
  notice: Notice | null;
  showNotice(text: string): void;
  /** Clears only if the id still matches, so a stale timer cannot hide a newer notice. */
  clearNotice(id: number): void;
}

let nextNoticeId = 0;

export const useNoticeStore = create<NoticeStore>((set) => ({
  notice: null,
  showNotice: (text) => {
    nextNoticeId += 1;
    set({ notice: { id: nextNoticeId, text } });
  },
  clearNotice: (id) => {
    set((state) => (state.notice?.id === id ? { notice: null } : {}));
  },
}));

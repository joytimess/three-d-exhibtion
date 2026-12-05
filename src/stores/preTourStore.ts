import { create } from 'zustand';
import {
  computePreTourProgress,
  type PreTourItem,
  type PreTourStage,
} from '@/lib/loading/preTour';

export type PreTourStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface PreTourState {
  items: PreTourItem[];
  done: Set<string>;
  failed: Record<string, string>;
  status: PreTourStatus;
  percent: number;
  stage: PreTourStage;
  startedAt: number | null;
  attempt: number;
  begin: (items: PreTourItem[]) => void;
  appendItems: (extraItems: PreTourItem[]) => void;
  markDone: (id: string) => void;
  markFailed: (id: string, reason: string) => void;
  expirePending: () => void;
  retry: () => void;
  reset: () => void;
}

export function selectBadBoothIds(
  state: Pick<PreTourState, 'items' | 'failed'>
): string[] {
  const bad = new Set<string>();
  for (const item of state.items) {
    if (!item.fatal && state.failed[item.id]) {
      const colonIdx = item.id.indexOf(':');
      if (colonIdx !== -1) {
        bad.add(item.id.slice(colonIdx + 1));
      }
    }
  }
  return Array.from(bad);
}

export const usePreTourStore = create<PreTourState>((set, get) => ({
  items: [],
  done: new Set<string>(),
  failed: {},
  status: 'idle',
  percent: 0,
  stage: 'metadata',
  startedAt: null,
  attempt: 0,

  begin: (items) => {
    const done = new Set<string>();
    const progress = computePreTourProgress(items, done);
    set({
      items: [...items],
      done,
      failed: {},
      status: progress.percent === 100 ? 'ready' : 'loading',
      percent: progress.percent,
      stage: progress.stage,
      startedAt: Date.now(),
    });
  },

  appendItems: (extraItems) => {
    if (extraItems.length === 0) return;
    const state = get();
    const existingIds = new Set(state.items.map((i) => i.id));
    const uniqueNew = extraItems.filter((i) => !existingIds.has(i.id));
    if (uniqueNew.length === 0) return;

    const nextItems = [...state.items, ...uniqueNew];
    const progress = computePreTourProgress(nextItems, state.done);
    const allDone = nextItems.every((i) => state.done.has(i.id));
    const nextPercent = allDone
      ? 100
      : Math.min(99, Math.max(state.percent, progress.percent));

    set({
      items: nextItems,
      percent: nextPercent,
      stage: progress.stage,
      status:
        state.status === 'error'
          ? 'error'
          : allDone
            ? 'ready'
            : 'loading',
    });
  },

  markDone: (id) => {
    const state = get();
    if (state.status === 'idle' || state.done.has(id)) return;
    const nextDone = new Set(state.done);
    nextDone.add(id);

    const progress = computePreTourProgress(state.items, nextDone);
    const allDone = state.items.every((i) => nextDone.has(i.id));
    const nextPercent = allDone
      ? 100
      : Math.min(99, Math.max(state.percent, progress.percent));

    set({
      done: nextDone,
      percent: nextPercent,
      stage: progress.stage,
      status:
        state.status === 'error'
          ? 'error'
          : allDone
            ? 'ready'
            : 'loading',
    });
  },

  markFailed: (id, reason) => {
    const state = get();
    if (state.status === 'idle') return;
    const item = state.items.find((i) => i.id === id);
    const nextFailed = { ...state.failed, [id]: reason };

    if (!item || item.fatal) {
      set({
        failed: nextFailed,
        status: 'error',
      });
      return;
    }

    const nextDone = new Set(state.done);
    nextDone.add(id);
    const progress = computePreTourProgress(state.items, nextDone);
    const allDone = state.items.every((i) => nextDone.has(i.id));
    const nextPercent = allDone
      ? 100
      : Math.min(99, Math.max(state.percent, progress.percent));

    set({
      done: nextDone,
      failed: nextFailed,
      percent: nextPercent,
      stage: progress.stage,
      status:
        state.status === 'error'
          ? 'error'
          : allDone
            ? 'ready'
            : 'loading',
    });
  },

  expirePending: () => {
    const state = get();
    if (state.status !== 'loading') return;

    const nextDone = new Set(state.done);
    const nextFailed = { ...state.failed };
    let hasFatalFailure = false;

    for (const item of state.items) {
      if (!nextDone.has(item.id)) {
        nextFailed[item.id] = 'timeout';
        if (item.fatal) {
          hasFatalFailure = true;
        } else {
          nextDone.add(item.id);
        }
      }
    }

    if (hasFatalFailure) {
      set({
        done: nextDone,
        failed: nextFailed,
        status: 'error',
      });
      return;
    }

    const progress = computePreTourProgress(state.items, nextDone);
    set({
      done: nextDone,
      failed: nextFailed,
      percent: progress.percent,
      stage: progress.stage,
      status: 'ready',
    });
  },

  retry: () => {
    const state = get();
    const nextFailed = { ...state.failed };
    const nextDone = new Set(state.done);

    for (const item of state.items) {
      if (nextFailed[item.id]) {
        delete nextFailed[item.id];
        nextDone.delete(item.id);
      }
    }

    const progress = computePreTourProgress(state.items, nextDone);
    set({
      done: nextDone,
      failed: nextFailed,
      percent: progress.percent,
      stage: progress.stage,
      status: progress.percent === 100 ? 'ready' : 'loading',
      startedAt: Date.now(),
      attempt: state.attempt + 1,
    });
  },

  reset: () => {
    set({
      items: [],
      done: new Set<string>(),
      failed: {},
      status: 'idle',
      percent: 0,
      stage: 'metadata',
      startedAt: null,
      attempt: 0,
    });
  },
}));

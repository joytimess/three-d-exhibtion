import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NoticeToast } from '@/components/exhibition/NoticeToast';
import { useNoticeStore } from '@/stores/noticeStore';

describe('NoticeToast (plan-02 Task 9)', () => {
  let unmount: () => void = () => {};

  beforeEach(() => {
    vi.useFakeTimers();
    useNoticeStore.setState({ notice: null });
  });

  afterEach(() => {
    unmount();
    vi.useRealTimers();
  });

  it('shows the current notice as a polite status message', () => {
    const view = render(React.createElement(NoticeToast));
    unmount = view.unmount;

    act(() => {
      useNoticeStore.getState().showNotice('Kursi sudah ditempati pengunjung lain');
    });

    const el = screen.getByRole('status');
    expect(el.textContent).toBe('Kursi sudah ditempati pengunjung lain');
    expect(el.getAttribute('aria-live')).toBe('polite');
  });

  it('hides itself after 3000 ms', () => {
    const view = render(React.createElement(NoticeToast));
    unmount = view.unmount;

    act(() => {
      useNoticeStore.getState().showNotice('Jalur terhalang, coba titik lain');
    });
    act(() => {
      vi.advanceTimersByTime(2999);
    });
    expect(screen.queryByRole('status')).not.toBeNull();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByRole('status')).toBeNull();
  });
});

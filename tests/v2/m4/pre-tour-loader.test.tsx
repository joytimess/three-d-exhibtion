import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  buildPreTourManifest,
  PRE_TOUR_STAGE_LABELS,
  PRE_TOUR_TIMEOUT_MS,
} from '@/lib/loading/preTour';
import { usePreTourStore } from '@/stores/preTourStore';
import { PreTourLoader } from '@/components/exhibition/PreTourLoader';

describe('M4.4 PreTourLoader overlay', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    usePreTourStore.getState().reset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows 0% and metadata label, then updates aria-valuenow as items finish', () => {
    const items = buildPreTourManifest([], [], [0, 1.6, -18]);
    usePreTourStore.getState().begin(items);

    render(<PreTourLoader onRetry={vi.fn()} onBack={vi.fn()} />);

    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '0');
    expect(screen.getByText(PRE_TOUR_STAGE_LABELS.metadata)).toBeInTheDocument();

    act(() => {
      usePreTourStore.getState().markDone('metadata');
      usePreTourStore.getState().markDone('building');
    });

    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
    expect(screen.getByText(PRE_TOUR_STAGE_LABELS.avatars)).toBeInTheDocument();
  });

  it('holds 100% for at least 300ms before fading out and unmounting', () => {
    const items = buildPreTourManifest([], [], [0, 1.6, -18]);
    usePreTourStore.getState().begin(items);

    render(<PreTourLoader onRetry={vi.fn()} onBack={vi.fn()} />);

    act(() => {
      for (const item of items) {
        usePreTourStore.getState().markDone(item.id);
      }
    });

    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');

    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(screen.queryByRole('progressbar')).not.toBeNull();

    act(() => {
      vi.advanceTimersByTime(301 + 350);
    });
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('shows fatal error state with Coba Lagi and Kembali buttons', () => {
    const onRetry = vi.fn();
    const onBack = vi.fn();
    const items = buildPreTourManifest([], [], [0, 1.6, -18]);
    usePreTourStore.getState().begin(items);
    usePreTourStore.getState().markFailed('building', '404');

    render(<PreTourLoader onRetry={onRetry} onBack={onBack} />);

    expect(screen.getByText('Ruang pameran gagal dimuat')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Coba Lagi' }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Kembali' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('timeout marks pending fatal items failed', () => {
    const items = buildPreTourManifest([], [], [0, 1.6, -18]);
    usePreTourStore.getState().begin(items);

    render(<PreTourLoader onRetry={vi.fn()} onBack={vi.fn()} />);

    act(() => {
      vi.advanceTimersByTime(PRE_TOUR_TIMEOUT_MS + 50);
    });

    expect(usePreTourStore.getState().status).toBe('error');
    expect(screen.getByText('Ruang pameran gagal dimuat')).toBeInTheDocument();
  });
});

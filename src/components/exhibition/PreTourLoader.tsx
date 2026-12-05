'use client';

import React, { useEffect, useState } from 'react';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import {
  PRE_TOUR_MIN_VISIBLE_MS,
  PRE_TOUR_STAGE_LABELS,
  PRE_TOUR_TIMEOUT_MS,
} from '@/lib/loading/preTour';
import { usePreTourStore } from '@/stores/preTourStore';

export interface PreTourLoaderProps {
  onRetry: () => void;
  onBack: () => void;
}

const FADE_DURATION_MS = 300;

export function PreTourLoader({
  onRetry,
  onBack,
}: PreTourLoaderProps): React.JSX.Element | null {
  const status = usePreTourStore((s) => s.status);
  const percent = usePreTourStore((s) => s.percent);
  const stage = usePreTourStore((s) => s.stage);
  const startedAt = usePreTourStore((s) => s.startedAt);
  const attempt = usePreTourStore((s) => s.attempt);
  const expirePending = usePreTourStore((s) => s.expirePending);

  const [dismissed, setDismissed] = useState(false);
  const [fading, setFading] = useState(false);

  // Reset visibility when a new loading attempt begins
  useEffect(() => {
    if (status === 'loading' || status === 'error') {
      setDismissed(false);
      setFading(false);
    }
  }, [status, attempt]);

  // Timeout guard while loading
  useEffect(() => {
    if (status !== 'loading') return;
    const timer = setTimeout(() => {
      expirePending();
    }, PRE_TOUR_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [status, attempt, expirePending]);

  // Hold at 100% for at least PRE_TOUR_MIN_VISIBLE_MS before fading out
  useEffect(() => {
    if (status !== 'ready') return;
    const elapsed = startedAt ? Date.now() - startedAt : 0;
    const waitMs = Math.max(0, PRE_TOUR_MIN_VISIBLE_MS - elapsed);

    let fadeTimer: ReturnType<typeof setTimeout> | null = null;
    const holdTimer = setTimeout(() => {
      setFading(true);
      fadeTimer = setTimeout(() => {
        setDismissed(true);
      }, FADE_DURATION_MS);
    }, waitMs);

    return () => {
      clearTimeout(holdTimer);
      if (fadeTimer) clearTimeout(fadeTimer);
    };
  }, [status, startedAt]);

  if (status === 'idle' || dismissed) {
    return null;
  }

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-canvas px-6 text-ink transition-opacity duration-300 ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="w-full max-w-md space-y-6">
        <div className="space-y-1 text-center">
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
            Museum Animasi Pra-Sinema
          </p>
          <h1 className="font-display text-4xl font-bold uppercase tracking-tight text-ink">
            Menyiapkan Ruang Pameran
          </h1>
        </div>

        {status === 'error' ? (
          <div className="space-y-4">
            <Banner tone="danger" title="Ruang pameran gagal dimuat">
              Periksa koneksi Anda lalu coba lagi.
            </Banner>
            <div className="flex items-center justify-center gap-3">
              <Button variant="primary" onClick={onRetry}>
                Coba Lagi
              </Button>
              <Button variant="secondary" onClick={onBack}>
                Kembali
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3 rounded-2xl border border-line bg-surface p-6 shadow-sm">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-medium text-ink-soft">
                {PRE_TOUR_STAGE_LABELS[stage]}
              </span>
              <span className="font-mono text-lg font-bold text-ink">
                {percent}%
              </span>
            </div>

            <div
              role="progressbar"
              aria-label="Progres pemuatan ruang pameran"
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-3 w-full overflow-hidden rounded-full border border-line bg-muted"
            >
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-200"
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

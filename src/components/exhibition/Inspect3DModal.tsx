'use client';

import React, { useEffect } from 'react';
import dynamic from 'next/dynamic';
import { resolveInspectableBooth } from '@/lib/exhibition/heroExhibit';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import { CategoryBadge } from './CategoryBadge';

const DynamicInspect3DCanvas = dynamic(
  () => import('@/components/three/Inspect3DCanvas'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full min-h-[320px] w-full items-center justify-center bg-muted text-sm text-ink-soft">
        Memuat objek 3D...
      </div>
    ),
  }
);

export function Inspect3DModal(): React.JSX.Element | null {
  const activeModal = useExhibitionStore((s) => s.activeModal);
  const selectedBoothId = useExhibitionStore((s) => s.selectedBoothId);
  const booths = useExhibitionStore((s) => s.booths);
  const inspectRpm = useExhibitionStore((s) => s.inspectRpm);
  const isPlaying = useExhibitionStore((s) => s.isPlaying);
  const setInspectRpm = useExhibitionStore((s) => s.setInspectRpm);
  const togglePlaying = useExhibitionStore((s) => s.togglePlaying);
  const closeInspection = useExhibitionStore((s) => s.closeInspection);

  const booth =
    activeModal === 'inspect3d'
      ? resolveInspectableBooth(selectedBoothId, booths)
      : null;

  useEffect(() => {
    if (!booth) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeInspection();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [booth, closeInspection]);

  if (!booth) {
    return null;
  }

  const supportsRotation = booth.interaction_type !== 'static';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Inspeksi 3D ${booth.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/75 p-4 backdrop-blur-sm"
    >
      <div className="flex h-[85vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
        <header className="flex items-center justify-between border-b border-line px-6 py-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-ink">{booth.title}</h2>
              <CategoryBadge category={booth.category} />
            </div>
            <p className="text-xs text-ink-soft">
              Seret untuk memutar 360° • Scroll / pinch untuk zoom
            </p>
          </div>
          <button
            type="button"
            onClick={closeInspection}
            className="rounded-lg border border-line bg-muted px-4 py-2 text-sm font-semibold text-ink transition hover:border-ink"
          >
            Tutup
          </button>
        </header>

        <div className="relative flex-1 bg-muted">
          <DynamicInspect3DCanvas
            modelUrl={booth.model_url}
            title={booth.title}
            interactionType={booth.interaction_type}
            spinAxis={booth.spin_axis}
            rpm={inspectRpm}
            defaultRpm={booth.default_rpm}
            isPlaying={isPlaying}
          />
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-line bg-surface px-6 py-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={togglePlaying}
              disabled={!supportsRotation}
              className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-canvas transition hover:bg-ink-soft disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <span className="text-xs text-ink-soft">
              Mode:{' '}
              <strong className="text-ink">{booth.interaction_type}</strong>
              {booth.interaction_type === 'axis_spin' && booth.spin_axis
                ? ` (Sumbu ${booth.spin_axis.toUpperCase()})`
                : ''}
            </span>
          </div>

          <div className="flex min-w-[240px] flex-1 items-center gap-3 sm:max-w-md">
            <label
              htmlFor="inspect-rpm-slider"
              className="whitespace-nowrap text-xs font-medium text-ink-soft"
            >
              Kecepatan RPM
            </label>
            <input
              id="inspect-rpm-slider"
              aria-label="Kecepatan RPM"
              type="range"
              min={0}
              max={booth.max_rpm}
              step={1}
              value={inspectRpm}
              disabled={!supportsRotation}
              onChange={(event) => setInspectRpm(Number(event.target.value))}
              className="w-full accent-ink disabled:opacity-50"
            />
            <span className="w-20 text-right font-mono text-sm font-bold text-ink">
              {inspectRpm} RPM
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}

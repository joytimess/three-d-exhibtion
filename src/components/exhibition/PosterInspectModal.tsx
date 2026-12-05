'use client';

import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { formatSlotLabel } from '@/lib/dashboard/workspace';
import {
  HERO_EXHIBIT_ID,
  resolveInspectableBooth,
} from '@/lib/exhibition/heroExhibit';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import { CategoryBadge } from './CategoryBadge';

function formatInteractionLabel(
  interactionType: string,
  spinAxis: string | null
): string {
  if (interactionType === 'axis_spin') {
    return spinAxis ? `Putar Sumbu ${spinAxis.toUpperCase()}` : 'Putar Sumbu';
  }
  if (interactionType === 'animation_clip') {
    return 'Klip Animasi';
  }
  return 'Statis';
}

export function PosterInspectModal(): React.JSX.Element | null {
  const activeModal = useExhibitionStore((s) => s.activeModal);
  const selectedBoothId = useExhibitionStore((s) => s.selectedBoothId);
  const booths = useExhibitionStore((s) => s.booths);
  const cameraReturnPose = useExhibitionStore((s) => s.cameraReturnPose);
  const openInspect3D = useExhibitionStore((s) => s.openInspect3D);
  const closeInspection = useExhibitionStore((s) => s.closeInspection);

  const [zoomed, setZoomed] = useState(false);

  const booth =
    activeModal === 'poster'
      ? resolveInspectableBooth(selectedBoothId, booths)
      : null;

  useEffect(() => {
    setZoomed(false);
  }, [selectedBoothId, activeModal]);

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

  const canInspect3D =
    Boolean(booth.model_url) && booth.id !== HERO_EXHIBIT_ID;

  const handleSwitchTo3D = () => {
    const pose = cameraReturnPose ?? {
      position: [0, 1.6, 0] as [number, number, number],
      yaw: 0,
      pitch: 0,
    };
    openInspect3D(booth.id, pose);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Poster ${booth.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-3 backdrop-blur-sm sm:p-5"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          closeInspection();
        }
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-line bg-surface text-ink shadow-2xl md:flex-row">
        {/* Editorial poster viewing stage */}
        <div className="relative flex min-h-[300px] flex-1 flex-col bg-canvas">
          <div className="flex items-center justify-between border-b border-line bg-surface/80 px-4 py-2.5">
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-ink-soft">
              {formatSlotLabel(booth.slot_index)} · Poster Edukatif
            </span>
            <button
              type="button"
              onClick={() => setZoomed((prev) => !prev)}
              className="rounded-lg border border-line bg-surface px-2.5 py-1 font-mono text-[11px] font-bold text-ink transition hover:border-ink"
            >
              {zoomed ? 'Pas Layar' : 'Perbesar'}
            </button>
          </div>

          <div className="flex flex-1 items-center justify-center overflow-auto bg-muted/70 p-4 sm:p-6">
            <div className="rounded-xl border border-line bg-surface p-2 shadow-md">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={booth.poster_url}
                alt={booth.title}
                className={
                  zoomed
                    ? 'h-auto w-[135%] max-w-none rounded-lg object-contain'
                    : 'max-h-[70vh] w-auto max-w-full rounded-lg object-contain'
                }
              />
            </div>
          </div>
        </div>

        {/* Editorial metadata rail */}
        <aside className="flex w-full shrink-0 flex-col border-t border-line bg-surface md:w-96 md:border-l md:border-t-0">
          <header className="space-y-2.5 border-b border-line bg-canvas px-6 py-5">
            <div className="flex flex-wrap items-center gap-2">
              <CategoryBadge category={booth.category} />
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                {formatSlotLabel(booth.slot_index)}
              </span>
            </div>
            <h2 className="font-display text-3xl font-bold uppercase leading-tight tracking-wide text-ink">
              {booth.title}
            </h2>
          </header>

          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            <div className="space-y-1.5">
              <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                Deskripsi Karya
              </p>
              <p className="whitespace-pre-line text-sm leading-relaxed text-ink-soft">
                {booth.description || 'Tidak ada deskripsi tambahan.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-canvas p-3.5 text-xs">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                  Mekanisme
                </p>
                <p className="mt-1 font-semibold text-ink">
                  {formatInteractionLabel(
                    booth.interaction_type,
                    booth.spin_axis
                  )}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                  Kecepatan RPM
                </p>
                <p className="mt-1 font-mono font-bold text-ink">
                  {booth.interaction_type === 'static'
                    ? 'Statis'
                    : `${booth.default_rpm} / ${booth.max_rpm} RPM`}
                </p>
              </div>
            </div>
          </div>

          <footer className="flex flex-col gap-2 border-t border-line bg-canvas px-6 py-4">
            {canInspect3D && (
              <button
                type="button"
                onClick={handleSwitchTo3D}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg border border-ink/15 bg-accent px-4 py-2.5 text-sm font-bold text-ink transition hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
              >
                Lihat Karya 3D
              </button>
            )}
            <Button
              variant="primary"
              className="w-full"
              onClick={closeInspection}
            >
              Tutup
            </Button>
          </footer>
        </aside>
      </div>
    </div>
  );
}

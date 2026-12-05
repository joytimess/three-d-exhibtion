'use client';

import React, { useEffect } from 'react';
import { useExhibitionStore } from '@/stores/exhibitionStore';

export function PosterInspectModal(): React.JSX.Element | null {
  const activeModal = useExhibitionStore((s) => s.activeModal);
  const selectedBoothId = useExhibitionStore((s) => s.selectedBoothId);
  const booths = useExhibitionStore((s) => s.booths);
  const closeInspection = useExhibitionStore((s) => s.closeInspection);

  const booth =
    activeModal === 'poster'
      ? booths.find((b) => b.id === selectedBoothId) ?? null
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Poster ${booth.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/75 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl md:flex-row">
        <div className="flex flex-1 items-center justify-center bg-muted p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={booth.poster_url}
            alt={booth.title}
            className="max-h-[75vh] w-auto max-w-full rounded-lg object-contain"
          />
        </div>

        <aside className="flex w-full flex-col justify-between gap-4 border-t border-line p-6 md:w-80 md:border-l md:border-t-0">
          <div className="space-y-3 overflow-y-auto">
            {booth.category && (
              <span className="inline-block rounded-full border border-ink/15 bg-accent px-2.5 py-0.5 font-mono text-xs font-bold text-ink">
                {booth.category.name}
              </span>
            )}
            <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-ink">{booth.title}</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink-soft">
              {booth.description || 'Tidak ada deskripsi tambahan.'}
            </p>
          </div>

          <button
            type="button"
            onClick={closeInspection}
            className="w-full rounded-lg bg-ink px-4 py-2.5 text-sm font-semibold text-canvas transition hover:bg-ink-soft"
          >
            Tutup
          </button>
        </aside>
      </div>
    </div>
  );
}

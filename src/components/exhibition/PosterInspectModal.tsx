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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl md:flex-row">
        <div className="flex flex-1 items-center justify-center bg-slate-950 p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={booth.poster_url}
            alt={booth.title}
            className="max-h-[75vh] w-auto max-w-full rounded-lg object-contain"
          />
        </div>

        <aside className="flex w-full flex-col justify-between gap-4 border-t border-slate-800 p-6 md:w-80 md:border-l md:border-t-0">
          <div className="space-y-3 overflow-y-auto">
            {booth.category && (
              <span className="inline-block rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 text-xs font-medium text-cyan-300">
                {booth.category.name}
              </span>
            )}
            <h2 className="text-xl font-bold text-white">{booth.title}</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-300">
              {booth.description ?? 'Tidak ada deskripsi tambahan.'}
            </p>
          </div>

          <button
            type="button"
            onClick={closeInspection}
            className="w-full rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400"
          >
            Tutup
          </button>
        </aside>
      </div>
    </div>
  );
}

'use client';

import React from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatSlotLabel } from '@/lib/dashboard/workspace';
import { JOSEPH_PLATEAU_PROFILE } from '@/lib/exhibition/heroExhibit';
import type { ProximityTarget } from '@/lib/exhibition/proximity';
import { CategoryBadge } from './CategoryBadge';

export interface ProximityInteractCardProps {
  target: ProximityTarget;
  heroDismissed: boolean;
  onDismissHero: () => void;
  onInspectPoster: (boothId: string) => void;
  onInspect3D: (boothId: string) => void;
  onInspectHero: () => void;
}

/**
 * Editorial Light Gallery (60-30-10) contextual overlay when the visitor stands
 * in front of a published artwork booth or faces the Joseph Plateau centerpiece.
 */
export function ProximityInteractCard({
  target,
  heroDismissed,
  onDismissHero,
  onInspectPoster,
  onInspect3D,
  onInspectHero,
}: ProximityInteractCardProps): React.JSX.Element | null {
  if (!target) {
    return null;
  }

  if (target.kind === 'hero') {
    if (heroDismissed) {
      return (
        <div className="pointer-events-none fixed bottom-[max(4.75rem,env(safe-area-inset-bottom))] right-4 z-20 sm:bottom-5">
          <button
            type="button"
            onClick={onInspectHero}
            className="pointer-events-auto inline-flex min-h-[42px] items-center gap-2 rounded-full border border-ink/20 bg-surface/95 px-4 py-2 font-mono text-xs font-bold uppercase tracking-wider text-ink shadow-lg backdrop-blur-md transition hover:border-ink hover:bg-canvas"
          >
            <span className="h-2 w-2 rounded-full bg-accent ring-1 ring-ink/30" aria-hidden="true" />
            Info Joseph Plateau
          </button>
        </div>
      );
    }

    return (
      <section
        aria-label="Informasi Tokoh Joseph Plateau"
        className="pointer-events-auto fixed bottom-[max(4.75rem,env(safe-area-inset-bottom))] left-4 right-4 z-20 mx-auto max-w-md overflow-hidden rounded-2xl border border-line bg-surface/95 text-ink shadow-2xl backdrop-blur-md sm:bottom-5 sm:left-auto sm:right-5 sm:mx-0"
      >
        <div className="flex items-center justify-between gap-2 border-b border-line bg-canvas px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span
              className="h-2 w-2 shrink-0 rounded-full bg-accent ring-1 ring-ink/30"
              aria-hidden="true"
            />
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              Tokoh Perintis • Hall Utama
            </span>
          </div>
          <button
            type="button"
            onClick={onDismissHero}
            aria-label="Sembunyikan kartu Joseph Plateau"
            className="rounded-md px-1.5 py-0.5 font-mono text-xs font-bold text-ink-soft transition hover:bg-muted hover:text-ink"
          >
            ✕
          </button>
        </div>

        <div className="space-y-3 p-4">
          <div>
            <h2 className="font-display text-2xl font-bold uppercase leading-tight tracking-wide text-ink">
              {JOSEPH_PLATEAU_PROFILE.fullName}
            </h2>
            <p className="mt-0.5 font-mono text-[11px] font-bold text-ink-soft">
              {JOSEPH_PLATEAU_PROFILE.lifespan} · {JOSEPH_PLATEAU_PROFILE.origin}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="accent">
              {JOSEPH_PLATEAU_PROFILE.landmarkInvention} ({JOSEPH_PLATEAU_PROFILE.inventionYear})
            </Badge>
            <Badge tone="neutral">Pencetus Animasi Konvensional</Badge>
          </div>

          <p className="text-xs leading-relaxed text-ink-soft">
            {JOSEPH_PLATEAU_PROFILE.proximitySummary}
          </p>

          <div className="rounded-xl border border-line bg-canvas/80 px-3 py-2.5 text-[11px] leading-relaxed text-ink-soft">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink">
              Penerapan Utama:{' '}
            </span>
            Cakram berputar bercelah radial menciptakan efek rana (<em>shutter</em>)
            pada rangkaian gambar <em>frame-by-frame</em>, menjadi cikal bakal{' '}
            <strong className="text-ink">Zoetrope</strong>,{' '}
            <strong className="text-ink">Praxinoscope</strong>, dan sinema modern.
          </div>

          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={onInspectHero}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-lg border border-ink/15 bg-accent px-4 py-2 text-xs font-bold text-ink transition hover:bg-accent-hover"
            >
              Biografi Lengkap &amp; Inspeksi 3D
            </button>
          </div>
        </div>
      </section>
    );
  }

  const { booth, slotIndex } = target;
  const hasPoster = Boolean(booth.poster_url);

  return (
    <section
      aria-label={`Interaksi karya ${booth.title}`}
      className="pointer-events-auto fixed bottom-[max(4.75rem,env(safe-area-inset-bottom))] left-4 right-4 z-20 mx-auto max-w-lg overflow-hidden rounded-2xl border border-line bg-surface/95 text-ink shadow-2xl backdrop-blur-md sm:bottom-5 sm:left-1/2 sm:right-auto sm:mx-0 sm:w-[30rem] sm:-translate-x-1/2"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line bg-canvas px-4 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
            {formatSlotLabel(slotIndex)}
          </span>
          <CategoryBadge category={booth.category} />
        </div>
        <span className="shrink-0 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
          Di Depan Karya
        </span>
      </div>

      <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="truncate font-display text-xl font-bold uppercase tracking-wide text-ink">
            {booth.title}
          </h2>
          {booth.description && (
            <p className="mt-0.5 line-clamp-1 text-xs text-ink-soft">
              {booth.description}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {hasPoster && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onInspectPoster(booth.id)}
            >
              Detail Poster
            </Button>
          )}
          <button
            type="button"
            onClick={() => onInspect3D(booth.id)}
            className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-ink/15 bg-accent px-3.5 py-1.5 text-xs font-bold text-ink transition hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
          >
            Detail Karya 3D
          </button>
        </div>
      </div>
    </section>
  );
}

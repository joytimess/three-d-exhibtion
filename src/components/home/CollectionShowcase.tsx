'use client';

import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { PRE_CINEMA_CATEGORIES } from '@/lib/constants/categories';
import {
  filterWorksByCategory,
  shuffleWorks,
  stepIndex,
  swipeDelta,
  type ShowcaseWork,
} from '@/lib/home/showcase';

// Client-only: the canvas is lazy and mounted after hydration (never on the server).
const ShowcaseCanvas = lazy(() => import('./ShowcaseCanvas'));

export interface CollectionShowcaseProps {
  works: readonly ShowcaseWork[];
}

function ChevronIcon({ direction }: { direction: 'left' | 'right' }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d={direction === 'left' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'} />
    </svg>
  );
}

/**
 * Home "Koleksi" panel: published 3D works from storage shown one at a time in
 * random order. Swipe (or arrows) moves to the next work; picking a category
 * narrows the carousel to that category, picking it again shows everything.
 */
export function CollectionShowcase({ works }: CollectionShowcaseProps): React.JSX.Element {
  // Server render keeps the given order; the random order is applied after mount
  // so server and client markup match.
  const [ordered, setOrdered] = useState<readonly ShowcaseWork[]>(works);
  const [mounted, setMounted] = useState(false);
  const [categorySlug, setCategorySlug] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const swipeStartX = useRef<number | null>(null);

  useEffect(() => {
    setOrdered(shuffleWorks(works));
    setMounted(true);
  }, [works]);

  const visible = useMemo(
    () => filterWorksByCategory(ordered, categorySlug),
    [ordered, categorySlug]
  );
  const current = visible.length > 0 ? visible[Math.min(index, visible.length - 1)] : null;

  const countBySlug = useMemo(() => {
    const counts = new Map<string, number>();
    for (const work of works) {
      if (work.categorySlug) {
        counts.set(work.categorySlug, (counts.get(work.categorySlug) ?? 0) + 1);
      }
    }
    return counts;
  }, [works]);

  function move(delta: number) {
    setIndex((i) => stepIndex(i, delta, visible.length));
  }

  function toggleCategory(slug: string) {
    setCategorySlug((prev) => (prev === slug ? null : slug));
    setIndex(0);
  }

  const selectedName = PRE_CINEMA_CATEGORIES.find((c) => c.slug === categorySlug)?.name;

  return (
    <aside
      aria-label="Kategori pameran"
      className="flex flex-col rounded-2xl bg-ink p-6 text-canvas sm:p-8"
    >
      <div className="flex items-center justify-between">
        <p className="font-mono text-xs uppercase tracking-widest text-canvas/70">Koleksi</p>
        {visible.length > 0 && (
          <p className="font-mono text-xs text-canvas/70" aria-live="polite">
            {String(Math.min(index, visible.length - 1) + 1).padStart(2, '0')} /{' '}
            {String(visible.length).padStart(2, '0')}
          </p>
        )}
      </div>

      <div
        role="group"
        aria-roledescription="carousel"
        aria-label="Karya unggulan 3D"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') move(1);
          if (event.key === 'ArrowLeft') move(-1);
        }}
        onPointerDown={(event) => {
          swipeStartX.current = event.clientX;
        }}
        onPointerUp={(event) => {
          if (swipeStartX.current === null) return;
          const delta = swipeDelta(event.clientX - swipeStartX.current);
          swipeStartX.current = null;
          if (delta !== 0) move(delta);
        }}
        onPointerCancel={() => {
          swipeStartX.current = null;
        }}
        className="relative mt-4 min-h-[260px] flex-1 select-none overflow-hidden rounded-xl border border-canvas/10 bg-canvas/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        style={{ touchAction: 'pan-y' }}
      >
        {current && mounted && (
          <div className="absolute inset-0">
            <Suspense fallback={null}>
              <ShowcaseCanvas key={current.id} work={current} />
            </Suspense>
          </div>
        )}

        {!current && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-canvas/70">
            {categorySlug
              ? `Belum ada karya ${selectedName ?? 'pada kategori ini'} yang tayang.`
              : 'Belum ada karya yang tayang.'}
          </div>
        )}

        {current && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-ink/90 to-transparent p-4">
            <div className="min-w-0">
              {current.categoryName && (
                <p className="font-mono text-[10px] uppercase tracking-widest text-accent">
                  {current.categoryName}
                </p>
              )}
              <p className="truncate font-display text-2xl font-bold uppercase leading-tight">
                {current.title}
              </p>
            </div>
            {visible.length > 1 && (
              <p className="hidden shrink-0 font-mono text-[10px] uppercase tracking-wider text-canvas/60 sm:block">
                Geser untuk karya lain
              </p>
            )}
          </div>
        )}

        {visible.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Karya sebelumnya"
              onClick={() => move(-1)}
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute left-2 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-canvas/25 bg-ink/70 text-canvas transition hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <ChevronIcon direction="left" />
            </button>
            <button
              type="button"
              aria-label="Karya berikutnya"
              onClick={() => move(1)}
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute right-2 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-canvas/25 bg-ink/70 text-canvas transition hover:border-accent hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <ChevronIcon direction="right" />
            </button>
          </>
        )}
      </div>

      <ol className="mt-6 flex flex-col">
        {PRE_CINEMA_CATEGORIES.map((category, i) => {
          const active = categorySlug === category.slug;
          const count = countBySlug.get(category.slug) ?? 0;
          return (
            <li key={category.slug} className="border-t border-accent">
              <button
                type="button"
                aria-pressed={active}
                onClick={() => toggleCategory(category.slug)}
                className={`group flex w-full items-baseline gap-4 px-1 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  active ? 'bg-accent text-ink' : 'hover:bg-canvas/10'
                }`}
              >
                <span className={`font-mono text-xs ${active ? 'text-ink' : 'text-accent'}`}>
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className="flex-1 font-display text-2xl font-bold uppercase tracking-tight">
                  {category.name}
                </span>
                <span
                  className={`font-mono text-[11px] ${active ? 'text-ink' : 'text-canvas/60'}`}
                  aria-label={`${count} karya`}
                >
                  {String(count).padStart(2, '0')}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}

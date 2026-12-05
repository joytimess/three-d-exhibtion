'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildBoothShareUrl,
  filterBooths,
} from '@/lib/exhibition/directory';
import { BOOTHS_PER_SEGMENT } from '@/lib/constants/exhibition';
import type { BoothWithCategory } from '@/types/database';

export interface LobbyDirectoryBoardProps {
  booths: BoothWithCategory[];
  onTeleportToBooth: (booth: BoothWithCategory) => void;
  onClose?: () => void;
}

export function LobbyDirectoryBoard({
  booths,
  onTeleportToBooth,
  onClose,
}: LobbyDirectoryBoardProps): React.JSX.Element {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const booth of booths) {
      const cat = booth.category?.name?.trim();
      if (cat) {
        set.add(cat);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [booths]);

  const filtered = useMemo(
    () => filterBooths(booths, query, selectedCategory),
    [booths, query, selectedCategory]
  );

  const handleCopyShareUrl = (boothId: string) => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : '';
    const url = buildBoothShareUrl(origin, boothId);

    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      void navigator.clipboard.writeText(url).catch(() => {
        // Ignore clipboard permission errors in restricted contexts
      });
    }

    setCopiedId(boothId);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      setCopiedId(null);
    }, 2000);
  };

  return (
    <aside
      aria-label="Direktori Karya Pameran"
      className="pointer-events-auto flex max-h-[72vh] w-full max-w-sm flex-col rounded-2xl border border-line bg-surface/95 p-4 text-ink shadow-xl backdrop-blur-md"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
            Lobi Awal • Direktori
          </p>
          <h2 className="font-display text-lg font-bold uppercase tracking-wide text-ink">
            Papan Direktori Karya ({filtered.length})
          </h2>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-line bg-muted px-2.5 py-1 text-xs font-medium text-ink transition hover:border-ink"
          >
            Tutup
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-col gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari karya atau deskripsi..."
          className="w-full rounded-xl border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-soft/60 focus:border-ink focus:outline-none"
        />

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
              selectedCategory === 'all'
                ? 'bg-ink text-canvas'
                : 'border border-line bg-muted text-ink-soft hover:border-ink'
            }`}
          >
            Semua
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                selectedCategory === cat
                  ? 'bg-ink text-canvas'
                  : 'border border-line bg-muted text-ink-soft hover:border-ink'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <p className="rounded-xl border border-line bg-muted p-4 text-center text-xs text-ink-soft">
            Tidak ada karya yang cocok dengan pencarian Anda.
          </p>
        ) : (
          filtered.map((booth) => {
            const segNum =
              typeof booth.slot_index === 'number'
                ? Math.floor(booth.slot_index / BOOTHS_PER_SEGMENT) + 1
                : 1;
            const isCopied = copiedId === booth.id;

            return (
              <div
                key={booth.id}
                className="rounded-xl border border-line bg-canvas/70 p-3 transition hover:border-ink/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-xs font-semibold text-ink">
                      {booth.title}
                    </h3>
                    <p className="mt-0.5 font-mono text-[11px] text-ink-soft">
                      {booth.category?.name || 'Umum'} • Segmen {segNum}
                    </p>
                  </div>
                </div>

                {booth.description && (
                  <p className="mt-1.5 line-clamp-2 text-[11px] text-ink-soft">
                    {booth.description}
                  </p>
                )}

                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onTeleportToBooth(booth)}
                    className="flex-1 rounded-lg bg-ink px-2.5 py-1.5 text-[11px] font-semibold text-canvas transition hover:bg-ink-soft"
                  >
                    Teleport ke Booth
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyShareUrl(booth.id)}
                    aria-label={`Salin tautan ${booth.title}`}
                    className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11px] font-medium text-ink transition hover:border-ink"
                  >
                    {isCopied ? 'Tersalin!' : 'Salin Tautan'}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}

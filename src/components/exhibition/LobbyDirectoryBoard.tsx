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
      className="pointer-events-auto flex max-h-[72vh] w-full max-w-sm flex-col rounded-2xl border border-slate-700/80 bg-slate-950/92 p-4 text-slate-100 shadow-2xl backdrop-blur-md"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-cyan-400">
            Lobi Awal • Direktori
          </p>
          <h2 className="text-sm font-bold text-white">
            Papan Direktori Karya ({filtered.length})
          </h2>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-300 transition hover:border-slate-500 hover:text-white"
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
          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
        />

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
              selectedCategory === 'all'
                ? 'bg-cyan-500 text-slate-950'
                : 'border border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
            }`}
          >
            Semua
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                selectedCategory === cat
                  ? 'bg-cyan-500 text-slate-950'
                  : 'border border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <p className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-center text-xs text-slate-400">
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
                className="rounded-xl border border-slate-800 bg-slate-900/75 p-3 transition hover:border-cyan-500/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-xs font-semibold text-white">
                      {booth.title}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {booth.category?.name || 'Umum'} • Segmen {segNum}
                    </p>
                  </div>
                </div>

                {booth.description && (
                  <p className="mt-1.5 line-clamp-2 text-[11px] text-slate-300">
                    {booth.description}
                  </p>
                )}

                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onTeleportToBooth(booth)}
                    className="flex-1 rounded-lg bg-cyan-500 px-2.5 py-1.5 text-[11px] font-semibold text-slate-950 transition hover:bg-cyan-400"
                  >
                    Teleport ke Booth
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyShareUrl(booth.id)}
                    aria-label={`Salin tautan ${booth.title}`}
                    className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:border-cyan-400 hover:text-cyan-300"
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

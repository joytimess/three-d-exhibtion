'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildBoothShareUrl,
  filterBooths,
} from '@/lib/exhibition/directory';
import { formatSlotLabel } from '@/lib/dashboard/workspace';
import type { BoothWithCategory, Category } from '@/types/database';
import { CategoryBadge } from './CategoryBadge';

export interface LobbyDirectoryBoardProps {
  booths: BoothWithCategory[];
  categories?: Category[];
  onTeleportToBooth: (booth: BoothWithCategory) => void;
  onClose?: () => void;
}

export function LobbyDirectoryBoard({
  booths,
  categories,
  onTeleportToBooth,
  onClose,
}: LobbyDirectoryBoardProps): React.JSX.Element {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const categoryItems = useMemo(() => {
    if (categories && categories.length > 0) {
      return categories.map((cat) => ({
        id: cat.id,
        name: cat.name,
        count: booths.filter((b) => b.category_id === cat.id).length,
      }));
    }

    const byId = new Map<string, { id: string; name: string; count: number }>();
    for (const booth of booths) {
      const id = booth.category?.id ?? booth.category_id;
      const name = booth.category?.name ?? 'Umum';
      const existing = byId.get(id);
      if (existing) {
        existing.count += 1;
      } else {
        byId.set(id, { id, name, count: 1 });
      }
    }
    return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [booths, categories]);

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
            Direktori Karya
          </p>
          <h2 className="font-display text-lg font-bold uppercase tracking-wide text-ink">
            Papan Direktori Karya ({filtered.length})
          </h2>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] rounded-lg border border-line bg-muted px-2.5 py-1 text-xs font-medium text-ink transition hover:border-ink"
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
          className="min-h-[40px] w-full rounded-xl border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-soft/60 focus:border-ink focus:outline-none"
        />

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`shrink-0 rounded-full px-2.5 py-1 font-mono text-[11px] font-bold transition ${
              selectedCategory === 'all'
                ? 'bg-ink text-canvas'
                : 'border border-line bg-muted text-ink-soft hover:border-ink'
            }`}
          >
            Semua ({booths.length})
          </button>
          {categoryItems.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`shrink-0 rounded-full px-2.5 py-1 font-mono text-[11px] font-bold transition ${
                selectedCategory === cat.id
                  ? 'bg-ink text-canvas'
                  : 'border border-line bg-muted text-ink-soft hover:border-ink'
              }`}
            >
              {cat.name} ({cat.count})
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <p className="rounded-xl border border-line bg-muted p-4 text-center text-xs text-ink-soft">
            {selectedCategory !== 'all' && query.trim() === ''
              ? 'Belum ada karya di kategori ini.'
              : 'Tidak ada karya yang cocok dengan pencarian Anda.'}
          </p>
        ) : (
          filtered.map((booth) => {
            const isCopied = copiedId === booth.id;

            return (
              <div
                key={booth.id}
                className="rounded-xl border border-line bg-canvas/70 p-3 transition hover:border-ink/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <h3 className="truncate text-xs font-semibold text-ink">
                      {booth.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <CategoryBadge category={booth.category} />
                      <span className="font-mono text-[11px] text-ink-soft">
                        {formatSlotLabel(booth.slot_index)}
                      </span>
                    </div>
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
                    className="min-h-[36px] flex-1 rounded-lg bg-ink px-2.5 py-1.5 text-[11px] font-semibold text-canvas transition hover:bg-ink-soft"
                  >
                    Teleport ke Booth
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyShareUrl(booth.id)}
                    aria-label={`Salin tautan ${booth.title}`}
                    className="min-h-[36px] rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11px] font-medium text-ink transition hover:border-ink"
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

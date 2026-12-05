'use client';

import React from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatSlotLabel } from '@/lib/dashboard/workspace';
import type { BoothWithCategory } from '@/types/database';

export interface WorksTableProps {
  booths: BoothWithCategory[];
  totalBoothsCount: number;
  selectedId: string | null;
  onSelect: (id: string, triggerEl: HTMLButtonElement) => void;
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function WorksTable({
  booths,
  totalBoothsCount,
  selectedId,
  onSelect,
}: WorksTableProps): React.JSX.Element {
  if (totalBoothsCount === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-line bg-surface px-6 py-16 text-center">
        <p className="text-sm font-medium text-ink-soft">
          Belum ada karya. Mulai dengan Unggah Karya.
        </p>
        <Link
          href="/dashboard/upload"
          className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-ink px-5 py-2.5 text-sm font-semibold text-canvas transition hover:bg-ink-soft"
        >
          Unggah Karya
        </Link>
      </div>
    );
  }

  if (booths.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface px-6 py-12 text-center text-sm text-ink-soft">
        Tidak ada karya yang cocok dengan filter saat ini.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="hidden grid-cols-[64px_1fr_170px_96px_110px_110px_88px] items-center gap-4 border-b border-line bg-muted px-4 py-2.5 font-mono text-[11px] font-bold uppercase tracking-wider text-ink-soft md:grid">
        <span>Poster</span>
        <span>Judul Karya</span>
        <span>Kategori</span>
        <span>Slot</span>
        <span>Status</span>
        <span className="text-right">Diperbarui</span>
        <span className="text-right">Aksi</span>
      </div>

      <ul className="divide-y divide-line">
        {booths.map((booth) => {
          const isSelected = selectedId === booth.id;
          return (
            <li key={booth.id}>
              <div
                className={`grid w-full grid-cols-[56px_1fr_auto] items-center gap-3 px-4 py-3 text-left transition hover:bg-canvas md:grid-cols-[64px_1fr_170px_96px_110px_110px_88px] md:gap-4 ${
                  isSelected ? 'bg-accent/20' : 'bg-surface'
                }`}
              >
                <div className="h-12 w-12 overflow-hidden rounded-lg border border-line bg-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={booth.poster_url}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                </div>

                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink">{booth.title}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 md:hidden">
                    <Badge tone="neutral">
                      {booth.category?.name ?? 'Tanpa Kategori'}
                    </Badge>
                    <span className="font-mono text-[11px] font-bold text-ink-soft">
                      {formatSlotLabel(booth.slot_index)}
                    </span>
                    <Badge tone={booth.status === 'published' ? 'success' : 'warning'}>
                      {booth.status === 'published' ? 'Tayang' : 'Draft'}
                    </Badge>
                  </div>
                </div>

                <div className="hidden md:block">
                  <Badge tone="neutral">
                    {booth.category?.name ?? 'Tanpa Kategori'}
                  </Badge>
                </div>

                <div className="hidden font-mono text-xs font-bold text-ink md:block">
                  {formatSlotLabel(booth.slot_index)}
                </div>

                <div className="hidden md:block">
                  <Badge tone={booth.status === 'published' ? 'success' : 'warning'}>
                    {booth.status === 'published' ? 'Tayang' : 'Draft'}
                  </Badge>
                </div>

                <div className="hidden text-right font-mono text-xs text-ink-soft md:block">
                  {formatDate(booth.updated_at)}
                </div>

                <div className="flex justify-end">
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Detail ${booth.title}`}
                    aria-haspopup="dialog"
                    onClick={(e) => onSelect(booth.id, e.currentTarget)}
                  >
                    Detail
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Switch';
import { formatSlotLabel } from '@/lib/dashboard/workspace';
import type { BoothStatus, BoothWithCategory, Category } from '@/types/database';

export interface WorkDetailDrawerProps {
  booth: BoothWithCategory;
  categories: Category[];
  isMutating: boolean;
  onClose: () => void;
  onStatusChange: (next: BoothStatus) => void;
  onDelete: () => void;
}

export function WorkDetailDrawer({
  booth,
  categories,
  isMutating,
  onClose,
  onStatusChange,
  onDelete,
}: WorkDetailDrawerProps): React.JSX.Element {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    setConfirmingDelete(false);
  }, [booth.id]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const categoryName =
    booth.category?.name ??
    categories.find((c) => c.id === booth.category_id)?.name ??
    'Tanpa Kategori';

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-ink/40 backdrop-blur-[2px]">
      <div
        className="flex-1"
        aria-hidden="true"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Detail karya ${booth.title}`}
        className="flex h-full w-full max-w-md flex-col border-l border-line bg-surface text-ink shadow-2xl"
      >
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-soft">
              {formatSlotLabel(booth.slot_index)}
            </p>
            <h2 className="truncate font-display text-2xl font-bold uppercase tracking-wide text-ink">
              {booth.title}
            </h2>
          </div>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Tutup
          </Button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <div className="overflow-hidden rounded-xl border border-line bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={booth.poster_url}
              alt={booth.title}
              className="max-h-64 w-full object-contain"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent">{categoryName}</Badge>
            <Badge tone={booth.status === 'published' ? 'success' : 'warning'}>
              {booth.status === 'published' ? 'Tayang' : 'Draft'}
            </Badge>
            <Badge tone="neutral">{formatSlotLabel(booth.slot_index)}</Badge>
          </div>

          <div className="rounded-xl border border-line bg-canvas p-4">
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-soft">
              Status Publikasi
            </p>
            <div className="mt-2.5 flex items-center justify-between">
              <Switch
                id={`status-switch-${booth.id}`}
                checked={booth.status === 'published'}
                disabled={isMutating}
                labelOff="Draft"
                labelOn="Tayang"
                onChange={(checked) =>
                  onStatusChange(checked ? 'published' : 'draft')
                }
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-soft">
              Deskripsi
            </p>
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink-soft">
              {booth.description || 'Tidak ada deskripsi.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-muted/60 p-3.5 text-xs">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase text-ink-soft">
                Interaksi
              </p>
              <p className="mt-0.5 font-semibold text-ink">
                {booth.interaction_type}
                {booth.interaction_type === 'axis_spin' && booth.spin_axis
                  ? ` (${booth.spin_axis.toUpperCase()})`
                  : ''}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] font-bold uppercase text-ink-soft">
                RPM (Awal / Maks)
              </p>
              <p className="mt-0.5 font-mono font-bold text-ink">
                {booth.default_rpm} / {booth.max_rpm} RPM
              </p>
            </div>
          </div>

          {confirmingDelete && (
            <div
              role="alert"
              className="space-y-3 rounded-xl border border-danger bg-danger/10 p-4 text-sm"
            >
              <p className="font-medium text-ink">
                Hapus karya &ldquo;{booth.title}&rdquo;? Berkas model dan poster ikut dihapus.
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  disabled={isMutating}
                  onClick={onDelete}
                >
                  Ya, Hapus
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isMutating}
                  onClick={() => setConfirmingDelete(false)}
                >
                  Batal
                </Button>
              </div>
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center gap-2 border-t border-line bg-canvas px-5 py-4">
          <Link
            href={`/dashboard/upload?edit=${encodeURIComponent(booth.id)}`}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink transition hover:border-ink"
          >
            Edit
          </Link>

          {booth.status === 'published' && (
            <Link
              href={`/exhibition?booth=${encodeURIComponent(booth.id)}`}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-ink transition hover:bg-accent-hover"
            >
              Lihat di 3D
            </Link>
          )}

          {!confirmingDelete && (
            <Button
              variant="danger"
              disabled={isMutating}
              onClick={() => setConfirmingDelete(true)}
            >
              Hapus
            </Button>
          )}
        </footer>
      </aside>
    </div>
  );
}

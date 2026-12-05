'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { MobileMenuSheet } from './MobileMenuSheet';

export interface ExhibitionHudProps {
  worksCount: number;
  onToggleDirectory: () => void;
  isDirectoryOpen: boolean;
  onChangeMode: () => void;
  readiness: React.ReactNode;
}

function detectIsMobile(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(max-width: 639px)').matches;
  }
  return window.innerWidth < 640;
}

export function ExhibitionHud({
  worksCount,
  onToggleDirectory,
  isDirectoryOpen,
  onChangeMode,
  readiness,
}: ExhibitionHudProps): React.JSX.Element {
  const [isMobile, setIsMobile] = useState<boolean>(detectIsMobile);
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    const update = () => setIsMobile(detectIsMobile());
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const formattedCount = `${String(Math.max(0, worksCount)).padStart(2, '0')} Karya`;

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-line bg-surface/90 px-4 text-ink backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            className="truncate font-display text-xl font-bold uppercase tracking-wide text-ink hover:text-ink-soft"
          >
            Pra-Sinema 3D
          </Link>
          <span className="h-4 w-px shrink-0 bg-line" aria-hidden="true" />
          <span className="shrink-0 font-mono text-xs font-bold text-ink-soft">
            {formattedCount}
          </span>
        </div>

        {isMobile ? (
          <button
            type="button"
            aria-label="Buka menu"
            aria-expanded={sheetOpen}
            onClick={() => setSheetOpen(true)}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-line bg-canvas px-3 font-mono text-xs font-bold text-ink transition hover:border-ink"
          >
            Menu
          </button>
        ) : (
          <nav className="flex items-center gap-2">
            {readiness}
            <Button
              variant={isDirectoryOpen ? 'primary' : 'secondary'}
              size="sm"
              onClick={onToggleDirectory}
            >
              {isDirectoryOpen ? 'Tutup Direktori' : 'Direktori Karya'}
            </Button>
            <Button variant="secondary" size="sm" onClick={onChangeMode}>
              Ganti Mode
            </Button>
          </nav>
        )}
      </header>

      {isMobile && (
        <MobileMenuSheet open={sheetOpen} onClose={() => setSheetOpen(false)}>
          <div className="flex items-center justify-between border-b border-line pb-3">
            <span className="font-mono text-xs font-bold uppercase tracking-wider text-ink-soft">
              Aksi Pameran
            </span>
            {readiness}
          </div>
          <Button
            variant={isDirectoryOpen ? 'primary' : 'secondary'}
            className="w-full"
            onClick={() => {
              onToggleDirectory();
              setSheetOpen(false);
            }}
          >
            {isDirectoryOpen ? 'Tutup Direktori' : 'Direktori Karya'}
          </Button>
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => {
              setSheetOpen(false);
              onChangeMode();
            }}
          >
            Ganti Mode
          </Button>
        </MobileMenuSheet>
      )}
    </>
  );
}

'use client';

import React, { useEffect, useId, useRef } from 'react';
import { Button } from '@/components/ui/Button';

export interface ConfirmDialogProps {
  title: string;
  /** Short mono eyebrow above the title. */
  eyebrow?: string;
  children: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  title,
  eyebrow = 'Konfirmasi',
  children,
  confirmLabel,
  cancelLabel = 'Batal',
  tone = 'primary',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps): React.JSX.Element {
  const uid = useId();
  const confirmRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    confirmRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        event.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onCancel, busy]);

  return (
    <div
      className="animate__animated animate__fadeIn app-anim fixed inset-0 z-[60] flex items-center justify-center bg-ink/50 px-4 py-6 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${uid}-title`}
        aria-describedby={`${uid}-desc`}
        className="animate__animated animate__zoomIn app-anim w-full max-w-sm overflow-hidden rounded-2xl border border-line bg-surface text-ink shadow-2xl"
      >
        <div className="space-y-2 px-6 pb-5 pt-5">
          <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-soft">
            {eyebrow}
          </p>
          <h2
            id={`${uid}-title`}
            className="font-display text-2xl font-bold uppercase tracking-wide text-ink"
          >
            {title}
          </h2>
          <div id={`${uid}-desc`} className="text-sm leading-relaxed text-ink-soft">
            {children}
          </div>
        </div>
        <footer className="flex items-center justify-end gap-2 border-t border-line bg-canvas px-6 py-4">
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button
            ref={confirmRef}
            variant={tone === 'danger' ? 'danger' : 'primary'}
            onClick={onConfirm}
            disabled={busy}
          >
            {confirmLabel}
          </Button>
        </footer>
      </div>
    </div>
  );
}

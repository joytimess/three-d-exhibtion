'use client';

import React, { useEffect } from 'react';

export interface MobileMenuSheetProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

export function MobileMenuSheet({
  open,
  onClose,
  children,
}: MobileMenuSheetProps): React.JSX.Element | null {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end bg-ink/45 backdrop-blur-[2px]">
      <div
        className="flex-1"
        aria-hidden="true"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Menu Pameran"
        className="max-h-[70dvh] w-full overflow-y-auto rounded-t-2xl border-t border-line bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-ink shadow-2xl"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line" aria-hidden="true" />
        <div className="flex flex-col gap-3">{children}</div>
      </div>
    </div>
  );
}

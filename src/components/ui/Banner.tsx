import React from 'react';

export type BannerTone = 'info' | 'warning' | 'danger' | 'success';

export interface BannerProps {
  tone: BannerTone;
  title?: string;
  children: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
}

const TONE_CLASSES: Record<BannerTone, string> = {
  info: 'border-info bg-surface text-ink',
  warning: 'border-warning bg-warning/20 text-ink',
  danger: 'border-danger bg-danger/10 text-ink',
  success: 'border-success bg-success/15 text-ink',
};

const DOT_CLASSES: Record<BannerTone, string> = {
  info: 'bg-info',
  warning: 'bg-warning',
  danger: 'bg-danger',
  success: 'bg-success',
};

export function Banner({
  tone,
  title,
  children,
  onDismiss,
  className = '',
}: BannerProps): React.JSX.Element {
  const role = tone === 'danger' || tone === 'warning' ? 'alert' : 'status';

  return (
    <div
      role={role}
      className={`flex items-start justify-between gap-3 rounded-xl border-l-4 border border-line px-4 py-3 text-sm ${TONE_CLASSES[tone]} ${className}`.trim()}
    >
      <div className="flex items-start gap-2.5">
        <span
          aria-hidden="true"
          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT_CLASSES[tone]}`}
        />
        <div className="space-y-0.5">
          {title && <p className="font-semibold text-ink">{title}</p>}
          <div className="text-ink-soft">{children}</div>
        </div>
      </div>

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup pemberitahuan"
          className="shrink-0 rounded-md border border-line bg-surface px-2 py-1 font-mono text-xs text-ink-soft transition hover:border-ink hover:text-ink"
        >
          Tutup
        </button>
      )}
    </div>
  );
}

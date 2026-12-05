import React from 'react';

export type BadgeTone =
  | 'neutral'
  | 'info'
  | 'success'
  | 'warning'
  | 'danger'
  | 'accent';

export interface BadgeProps {
  tone?: BadgeTone;
  className?: string;
  children: React.ReactNode;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'border-line bg-muted text-ink-soft',
  info: 'border-info/30 bg-info/15 text-ink',
  success: 'border-success/40 bg-success/20 text-ink',
  warning: 'border-warning/50 bg-warning/25 text-ink',
  danger: 'border-danger/40 bg-danger/15 text-danger',
  accent: 'border-ink/15 bg-accent text-ink',
};

export function Badge({
  tone = 'neutral',
  className = '',
  children,
}: BadgeProps): React.JSX.Element {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold tracking-wide ${TONE_CLASSES[tone]} ${className}`.trim()}
    >
      {children}
    </span>
  );
}

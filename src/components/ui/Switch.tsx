'use client';

import React from 'react';

export interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  labelOff: string;
  labelOn: string;
  id: string;
  disabled?: boolean;
}

export function Switch({
  checked,
  onChange,
  labelOff,
  labelOn,
  id,
  disabled = false,
}: SwitchProps): React.JSX.Element {
  return (
    <div className="inline-flex items-center gap-3">
      <span
        className={`font-mono text-xs font-bold uppercase tracking-wider ${
          !checked ? 'text-ink' : 'text-ink-soft/60'
        }`}
      >
        {labelOff}
      </span>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={`${labelOff} atau ${labelOn}`}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:cursor-not-allowed disabled:opacity-50 ${
          checked
            ? 'border-ink bg-accent'
            : 'border-line bg-muted'
        }`}
      >
        <span
          aria-hidden="true"
          className={`inline-block h-5 w-5 transform rounded-full bg-ink transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
      <span
        className={`font-mono text-xs font-bold uppercase tracking-wider ${
          checked ? 'text-ink' : 'text-ink-soft/60'
        }`}
      >
        {labelOn}
      </span>
    </div>
  );
}

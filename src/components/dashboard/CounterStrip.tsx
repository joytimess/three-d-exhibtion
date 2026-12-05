import React from 'react';
import type { DashboardCounters } from '@/lib/dashboard/workspace';

export interface CounterStripProps {
  counters: DashboardCounters;
}

export function CounterStrip({ counters }: CounterStripProps): React.JSX.Element {
  return (
    <section
      aria-label="Ringkasan Pameran"
      className="grid grid-cols-2 gap-3 lg:grid-cols-4"
    >
      <div
        data-testid="counter-total"
        className="rounded-xl border border-line bg-surface p-4"
      >
        <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-soft">
          Total Karya
        </p>
        <p className="mt-2 font-poster text-4xl tracking-tight text-ink">
          {counters.total}
        </p>
      </div>

      <div
        data-testid="counter-published"
        className="rounded-xl border border-line bg-surface p-4"
      >
        <div className="flex items-center justify-between">
          <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-soft">
            Tayang
          </p>
          <span className="h-2.5 w-2.5 rounded-full bg-success" aria-hidden="true" />
        </div>
        <p className="mt-2 font-poster text-4xl tracking-tight text-ink">
          {counters.published}
        </p>
      </div>

      <div
        data-testid="counter-draft"
        className="rounded-xl border border-line bg-surface p-4"
      >
        <div className="flex items-center justify-between">
          <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-soft">
            Draft
          </p>
          <span className="h-2.5 w-2.5 rounded-full bg-warning" aria-hidden="true" />
        </div>
        <p className="mt-2 font-poster text-4xl tracking-tight text-ink">
          {counters.draft}
        </p>
      </div>

      <div
        data-testid="counter-slots"
        className="rounded-xl border border-ink bg-ink p-4 text-canvas"
      >
        <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-accent">
          Slot Terpakai
        </p>
        <p className="mt-2 font-poster text-4xl tracking-tight text-canvas">
          {counters.slotsUsed} / {counters.slotCapacity}
        </p>
      </div>
    </section>
  );
}

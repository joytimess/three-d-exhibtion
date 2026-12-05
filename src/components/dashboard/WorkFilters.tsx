'use client';

import React from 'react';
import type { DashboardFilter, StatusFilter } from '@/lib/dashboard/workspace';
import type { Category } from '@/types/database';

export interface WorkFiltersProps {
  filter: DashboardFilter;
  categories: Category[];
  onChange: (next: DashboardFilter) => void;
}

const STATUS_TABS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Semua' },
  { value: 'published', label: 'Tayang' },
  { value: 'draft', label: 'Draft' },
];

export function WorkFilters({
  filter,
  categories,
  onChange,
}: WorkFiltersProps): React.JSX.Element {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:flex-row sm:items-center sm:justify-between">
      <div
        role="group"
        aria-label="Filter Status"
        className="inline-flex rounded-lg border border-line bg-muted p-1"
      >
        {STATUS_TABS.map((tab) => {
          const active = filter.status === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange({ ...filter, status: tab.value })}
              className={`min-h-[36px] rounded-md px-3 font-mono text-xs font-bold transition ${
                active
                  ? 'bg-ink text-canvas'
                  : 'text-ink-soft hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-1 flex-col gap-2 sm:max-w-lg sm:flex-row">
        <select
          aria-label="Filter Kategori"
          value={filter.categoryId}
          onChange={(e) => onChange({ ...filter, categoryId: e.target.value })}
          className="min-h-[40px] rounded-lg border border-line bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none focus:ring-2 focus:ring-accent"
        >
          <option value="all">Semua Kategori</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>

        <input
          type="search"
          aria-label="Cari karya"
          value={filter.query}
          onChange={(e) => onChange({ ...filter, query: e.target.value })}
          placeholder="Cari judul, kategori, atau slot"
          className="min-h-[40px] flex-1 rounded-lg border border-line bg-canvas px-3 text-sm text-ink placeholder:text-ink-soft/60 focus:border-ink focus:outline-none focus:ring-2 focus:ring-accent"
        />
      </div>
    </div>
  );
}

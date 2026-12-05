'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MuseumFloorPlan } from '@/components/onboarding/MuseumFloorPlan';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { THEME_HEX } from '@/lib/constants/theme';
import {
  filterSlotOptions,
  type SlotFilterMode,
  type SlotOption,
} from '@/lib/exhibition/slotMap';

export interface SlotPickerProps {
  id: string;
  /** Selected slot index as a string ('' = nothing chosen). */
  value: string;
  options: readonly SlotOption[];
  onChange: (next: string) => void;
  disabled?: boolean;
  invalid?: boolean;
}

const FILTERS: ReadonlyArray<{ mode: SlotFilterMode; label: string }> = [
  { mode: 'all', label: 'Semua' },
  { mode: 'free', label: 'Kosong' },
  { mode: 'taken', label: 'Terisi' },
];

function statusBadge(option: SlotOption): React.JSX.Element {
  if (option.isCurrent) return <Badge tone="accent">Slot karya ini</Badge>;
  if (option.occupant) return <Badge tone="danger">Terisi</Badge>;
  return <Badge tone="success">Kosong</Badge>;
}

function dotColors(option: SlotOption): { fill: string; text: string } {
  if (option.isCurrent) return { fill: THEME_HEX.success, text: THEME_HEX.ink };
  if (option.occupant) return { fill: THEME_HEX.danger, text: THEME_HEX.surface };
  return { fill: THEME_HEX.accent, text: THEME_HEX.ink };
}

function SlotDots({
  options,
  selectedIndex,
  hoverIndex,
  onHover,
  onPick,
}: {
  options: readonly SlotOption[];
  selectedIndex: number | null;
  hoverIndex: number | null;
  onHover: (index: number | null) => void;
  onPick: (option: SlotOption) => void;
}): React.JSX.Element {
  const hovered = hoverIndex !== null ? options[hoverIndex] : undefined;
  return (
    <g>
      {options.map((option) => {
        const { fill, text } = dotColors(option);
        const selected = selectedIndex === option.index;
        const lit = hoverIndex === option.index;
        return (
          <g
            key={option.index}
            data-testid={`slot-dot-${option.index}`}
            data-state={option.occupant && !option.isCurrent ? 'taken' : 'free'}
            onClick={() => onPick(option)}
            onMouseEnter={() => onHover(option.index)}
            onMouseLeave={() => onHover(null)}
            style={{ cursor: option.selectable ? 'pointer' : 'not-allowed' }}
          >
            {selected && (
              <circle
                cx={option.x}
                cy={option.y}
                r={40}
                fill="none"
                stroke={THEME_HEX.surface}
                strokeWidth={7}
              />
            )}
            <circle
              cx={option.x}
              cy={option.y}
              r={lit ? 32 : 28}
              fill={fill}
              stroke={THEME_HEX.ink}
              strokeWidth={5}
              opacity={option.selectable || lit ? 1 : 0.92}
            />
            <text
              x={option.x}
              y={option.y + 9}
              textAnchor="middle"
              fontFamily="Space Mono, monospace"
              fontWeight={700}
              fontSize={26}
              fill={text}
            >
              {String(option.index + 1).padStart(2, '0')}
            </text>
          </g>
        );
      })}

      {hovered && (
        <g pointerEvents="none">
          {(() => {
            const text = `${hovered.label} · ${
              hovered.occupant ? `Terisi: ${hovered.occupant.title}` : 'Kosong'
            }`;
            const clipped = text.length > 40 ? `${text.slice(0, 39)}…` : text;
            const width = Math.max(240, clipped.length * 19 + 40);
            const x = Math.min(Math.max(hovered.x - width / 2, 110), 1550 - width);
            const above = hovered.y > 560;
            const y = above ? hovered.y - 100 : hovered.y + 50;
            return (
              <>
                <rect
                  x={x}
                  y={y}
                  width={width}
                  height={52}
                  rx={10}
                  fill={THEME_HEX.surface}
                  stroke={THEME_HEX.ink}
                  strokeWidth={4}
                />
                <text
                  x={x + width / 2}
                  y={y + 35}
                  textAnchor="middle"
                  fontFamily="Space Mono, monospace"
                  fontWeight={700}
                  fontSize={26}
                  fill={THEME_HEX.ink}
                >
                  {clipped}
                </text>
              </>
            );
          })()}
        </g>
      )}
    </g>
  );
}

export function SlotPicker({
  id,
  value,
  options,
  onChange,
  disabled = false,
  invalid = false,
}: SlotPickerProps): React.JSX.Element {
  const uid = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<SlotFilterMode>('all');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const selectedIndex = value === '' ? null : Number(value);
  const selected = selectedIndex === null ? undefined : options[selectedIndex];

  const filtered = useMemo(
    () => filterSlotOptions(options, query, mode),
    [options, query, mode]
  );
  const selectable = useMemo(() => filtered.filter((o) => o.selectable), [filtered]);

  const freeCount = options.filter((o) => o.occupant === null).length;
  const takenCount = options.length - freeCount;

  function openPicker() {
    setQuery('');
    setMode('all');
    setActiveIndex(selectedIndex);
    setHoverIndex(null);
    setOpen(true);
  }

  function closePicker() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function pick(option: SlotOption) {
    if (!option.selectable) return;
    onChange(String(option.index));
    closePicker();
  }

  useEffect(() => {
    if (open) searchRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open || activeIndex === null) return;
    const el = listRef.current?.querySelector<HTMLElement>(
      `[data-slot-index="${activeIndex}"]`
    );
    el?.scrollIntoView?.({ block: 'nearest' });
  }, [open, activeIndex]);

  function moveActive(delta: 1 | -1) {
    if (selectable.length === 0) return;
    const pos = selectable.findIndex((o) => o.index === activeIndex);
    const next =
      pos === -1
        ? delta === 1
          ? 0
          : selectable.length - 1
        : (pos + delta + selectable.length) % selectable.length;
    setActiveIndex(selectable[next].index);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closePicker();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveActive(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveActive(-1);
    } else if (event.key === 'Enter' && event.target === searchRef.current) {
      event.preventDefault();
      const target =
        selectable.find((o) => o.index === activeIndex) ?? selectable[0];
      if (target) pick(target);
    }
  }

  const mapSelected = selectedIndex;

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={openPicker}
        className={`mt-1.5 flex min-h-[42px] w-full items-center justify-between gap-2 rounded-lg border ${
          invalid ? 'border-danger' : 'border-line'
        } bg-canvas px-3 text-left font-mono text-sm text-ink focus:border-ink focus:outline-none focus:ring-2 focus:ring-accent disabled:cursor-not-allowed disabled:opacity-50`}
      >
        <span className="min-w-0 truncate">
          {selected ? (
            <>
              {selected.label}
              <span className="text-ink-soft"> · {selected.zone}</span>
            </>
          ) : (
            <span className="text-ink-soft">Pilih slot</span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {selected && statusBadge(selected)}
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            className="h-4 w-4 text-ink-soft"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 8l5 5 5-5" />
          </svg>
        </span>
      </button>

      {open && (
        <div
          className="animate__animated animate__fadeIn app-anim fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4 py-6 backdrop-blur-[2px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closePicker();
          }}
          onKeyDown={handleKeyDown}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${uid}-title`}
            className="animate__animated animate__zoomIn app-anim flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-line bg-surface text-ink shadow-2xl"
          >
            <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-soft">
                  Slot Pameran · {freeCount} kosong · {takenCount} terisi
                </p>
                <h2
                  id={`${uid}-title`}
                  className="font-display text-2xl font-bold uppercase tracking-wide text-ink"
                >
                  Pilih Slot Pameran
                </h2>
              </div>
              <Button variant="secondary" size="sm" onClick={closePicker}>
                Tutup
              </Button>
            </header>

            <div className="grid min-h-0 flex-1 gap-0 overflow-hidden lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
              <div className="flex min-h-0 flex-col gap-3 border-b border-line p-4 lg:border-b-0 lg:border-r">
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveIndex(null);
                  }}
                  placeholder="Cari nomor slot, zona, atau judul karya"
                  aria-label="Cari slot"
                  aria-controls={`${uid}-list`}
                  className="w-full rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-soft/50 focus:border-ink focus:outline-none focus:ring-2 focus:ring-accent"
                />

                <div
                  role="group"
                  aria-label="Filter status slot"
                  className="flex gap-1.5"
                >
                  {FILTERS.map((f) => (
                    <button
                      key={f.mode}
                      type="button"
                      aria-pressed={mode === f.mode}
                      onClick={() => {
                        setMode(f.mode);
                        setActiveIndex(null);
                      }}
                      className={`rounded-md border px-3 py-1.5 font-mono text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        mode === f.mode
                          ? 'border-ink bg-ink text-canvas'
                          : 'border-line bg-surface text-ink-soft hover:border-ink hover:text-ink'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <ul
                  ref={listRef}
                  id={`${uid}-list`}
                  role="listbox"
                  aria-label="Daftar slot"
                  className="max-h-[42vh] min-h-[160px] flex-1 divide-y divide-line overflow-y-auto rounded-xl border border-line lg:max-h-[56vh]"
                >
                  {filtered.length === 0 && (
                    <li className="px-4 py-8 text-center text-sm text-ink-soft">
                      Tidak ada slot yang cocok.
                    </li>
                  )}
                  {filtered.map((option) => {
                    const isSelected = selectedIndex === option.index;
                    const isActive = activeIndex === option.index;
                    return (
                      <li
                        key={option.index}
                        role="option"
                        aria-selected={isSelected}
                        aria-disabled={!option.selectable}
                        data-slot-index={option.index}
                        data-testid={`slot-option-${option.index}`}
                        onClick={() => pick(option)}
                        onMouseEnter={() => setHoverIndex(option.index)}
                        onMouseLeave={() => setHoverIndex(null)}
                        className={`flex items-center justify-between gap-3 px-3.5 py-2.5 ${
                          option.selectable
                            ? 'cursor-pointer hover:bg-canvas'
                            : 'cursor-not-allowed bg-muted/50'
                        } ${isSelected ? 'bg-accent/30' : ''} ${
                          isActive ? 'ring-2 ring-inset ring-ink' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <p
                            className={`font-mono text-sm font-bold ${
                              option.selectable ? 'text-ink' : 'text-ink-soft'
                            }`}
                          >
                            {option.label}
                            <span className="font-normal text-ink-soft">
                              {' '}
                              · {option.zone}
                            </span>
                          </p>
                          {option.occupant && (
                            <p className="truncate text-xs text-ink-soft">
                              {option.isCurrent ? 'Karya ini: ' : 'Dipakai: '}
                              {option.occupant.title}
                            </p>
                          )}
                        </div>
                        {statusBadge(option)}
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="flex min-h-0 flex-col gap-3 overflow-y-auto bg-muted/40 p-4">
                <MuseumFloorPlan
                  hideYouAreHere
                  className="h-auto w-full rounded-xl"
                  overlay={
                    <SlotDots
                      options={options}
                      selectedIndex={mapSelected}
                      hoverIndex={hoverIndex}
                      onHover={setHoverIndex}
                      onPick={pick}
                    />
                  }
                />
                <ul
                  aria-label="Legenda peta slot"
                  className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-[11px] font-bold text-ink-soft"
                >
                  <li className="flex items-center gap-1.5">
                    <span className="h-3.5 w-3.5 rounded-full border-2 border-ink bg-accent" />
                    Kosong
                  </li>
                  <li className="flex items-center gap-1.5">
                    <span className="h-3.5 w-3.5 rounded-full border-2 border-ink bg-danger" />
                    Terisi
                  </li>
                  <li className="flex items-center gap-1.5">
                    <span className="h-3.5 w-3.5 rounded-full border-2 border-ink bg-success" />
                    Slot karya ini
                  </li>
                  <li className="flex items-center gap-1.5">
                    <span className="h-3.5 w-3.5 rounded-full border-2 border-ink bg-surface ring-2 ring-surface" />
                    Dipilih
                  </li>
                </ul>
                <p className="text-xs text-ink-soft">
                  Klik titik kosong pada peta atau pilih dari daftar. Slot yang
                  sudah terisi tidak dapat dipilih.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

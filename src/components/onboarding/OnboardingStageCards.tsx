'use client';

import React from 'react';
import { Button } from '@/components/ui/Button';
import {
  AVATAR_PRESETS,
  type AvatarPresetId,
} from '@/lib/multiplayer/avatarPresets';
import type { OnboardingMode, OnboardingStage } from '@/lib/onboarding/stages';
import { MuseumFloorPlan } from './MuseumFloorPlan';

export interface OnboardingStageCardsProps {
  stage: OnboardingStage;
  selectedMode: OnboardingMode | null;
  avatarPreset: AvatarPresetId;
  isStarting: boolean;
  /** True after the visitor tried to scroll past the mode lock. */
  nudge: boolean;
  onSelectMode(mode: OnboardingMode): void;
  onSelectAvatar(preset: AvatarPresetId): void;
  onJump(stage: OnboardingStage): void;
  onStart(): void;
}

const MODE_OPTIONS: ReadonlyArray<{
  id: OnboardingMode;
  tag: string;
  tagClass: string;
  label: string;
  points: readonly string[];
}> = [
  {
    id: 'non-vr',
    tag: 'Desktop & HP',
    tagClass: 'text-info',
    label: 'Mode Non-VR',
    points: [
      'Klik penanda jejak lantai untuk berjalan',
      'Seret layar untuk menoleh 360°',
      'Klik karya 3D untuk inspeksi & atur RPM',
    ],
  },
  {
    id: 'vr',
    tag: 'Google Cardboard',
    tagClass: 'text-warning',
    label: 'Mode VR Cardboard',
    points: [
      'Split-screen stereo + sensor gyroscope',
      'Tatap target 1,5 detik (Gaze Reticle)',
      'Tanpa controller fisik tambahan',
    ],
  },
];

const AVATAR_ROLE: Record<AvatarPresetId, string> = {
  terracotta: 'Cardigan Terracotta · GLB',
  sage: 'Jaket Sage + Kacamata · GLB',
  charcoal: 'Sweater Charcoal + Tote · GLB',
};

const GLASS =
  'w-full max-w-[980px] rounded-xl border border-line bg-canvas/90 text-ink backdrop-blur-[10px]';

export function OnboardingStageCards({
  stage,
  selectedMode,
  avatarPreset,
  isStarting,
  nudge,
  onSelectMode,
  onSelectAvatar,
  onJump,
  onStart,
}: OnboardingStageCardsProps): React.JSX.Element {
  const testId = `stage-card-${stage}`;

  if (stage === 0) {
    return (
      <div data-testid={testId} className="max-w-2xl space-y-5 px-4 text-center">
        <h2 className="font-display text-5xl font-extrabold uppercase leading-[0.9] tracking-tight text-canvas sm:text-7xl md:text-8xl">
          Buka tirai ruang pameran
        </h2>
        <p className="mx-auto max-w-lg text-sm leading-relaxed text-canvas/85 sm:text-base">
          Gulir ke bawah untuk membuka tirai 3D secara perlahan dan meluncur
          masuk ke dalam galeri virtual.
        </p>
        <div className="pt-3">
          <button
            type="button"
            onClick={() => onJump(1)}
            className="inline-flex min-h-11 items-center gap-2.5 rounded-full border border-ink bg-accent px-5 py-3 font-mono text-xs font-bold uppercase text-ink transition hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info focus-visible:ring-offset-2"
          >
            <span>Gulir untuk membuka tirai</span>
            <span aria-hidden="true" className="inline-block motion-safe:animate-bounce">↓</span>
          </button>
        </div>
      </div>
    );
  }

  if (stage === 1) {
    return (
      <div
        data-testid={testId}
        className={`${GLASS} grid grid-cols-1 items-center gap-6 p-5 sm:p-8 lg:grid-cols-12`}
      >
        <div className="space-y-3.5 lg:col-span-7">
          <h2 className="font-display text-4xl font-extrabold uppercase leading-[0.94] sm:text-6xl">
            Museum Animasi Pra-Sinema
          </h2>
          <p className="text-sm leading-relaxed text-ink-soft sm:text-base">
            Jelajahi galeri arsitektur virtual 8 ruangan langsung dari browser.
            Dilengkapi 32 slot booth karya interaktif dan monumen{' '}
            <strong>Joseph Plateau</strong> di Hall Utama — dari Thaumatrope
            hingga Phenakistoscope.
          </p>
          <ul className="flex flex-wrap gap-2 pt-1 font-mono text-[11px]">
            {['8 Ruang Cluster', '32 Slot Booth', 'Tanpa Login Tamu'].map((t) => (
              <li key={t} className="rounded border border-line bg-surface px-2.5 py-1 font-bold">
                {t}
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-2.5 rounded-[10px] border border-line bg-surface p-3.5 lg:col-span-5">
          <div className="font-mono text-[10px]">
            <span className="font-bold">Denah Museum</span>
          </div>
          <MuseumFloorPlan />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => onJump(2)}
              className="min-h-8 font-mono text-[11px] font-bold hover:text-info focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info"
            >
              Lanjut gulir ke Mode Jelajah ↓
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (stage === 2) {
    const picked = selectedMode !== null;
    const pickedLabel = selectedMode === 'vr' ? 'Mode VR Cardboard' : 'Mode Non-VR';
    return (
      <div data-testid={testId} className={`${GLASS} space-y-5 p-5 sm:p-8`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-4xl font-extrabold uppercase leading-[0.95] sm:text-5xl">
              Dua mode jelajah, satu galeri
            </h2>
          </div>
          <button
            type="button"
            aria-disabled={!picked}
            onClick={() => onJump(3)}
            className={`min-h-9 rounded-full border px-3.5 py-1.5 font-mono text-[11px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info ${
              picked
                ? 'border-ink/20 bg-accent text-ink hover:bg-ink hover:text-canvas'
                : 'border-line bg-muted text-ink-soft'
            }`}
          >
            {picked ? 'Scroll ke tahap akhir ↓' : 'Pilih salah satu mode untuk melanjutkan'}
          </button>
        </div>

        <div
          role="status"
          data-testid="mode-lock-banner"
          data-nudge={String(nudge && !picked)}
          className={`flex items-center gap-2 rounded-lg border px-3.5 py-2 font-mono text-xs ${
            picked
              ? 'border-success bg-canvas'
              : nudge
                ? 'border-danger bg-danger/10'
                : 'border-warning bg-canvas'
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-2 w-2 shrink-0 rounded-full ${
              picked ? 'bg-success' : nudge ? 'bg-danger' : 'bg-warning'
            }`}
          />
          <span>
            {picked
              ? `${pickedLabel} dipilih — scroll terbuka, silakan lanjut ke tahap 03.`
              : 'Scroll terkunci sementara — wajib pilih Mode Non-VR atau Mode VR Cardboard dulu agar tidak terlewat.'}
          </span>
        </div>

        <div role="radiogroup" aria-label="Mode jelajah" className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {MODE_OPTIONS.map((option) => {
            const checked = selectedMode === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={checked}
                aria-label={option.label}
                onClick={() => onSelectMode(option.id)}
                className={`rounded-xl border-[1.5px] p-5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info ${
                  checked
                    ? 'border-ink bg-ink text-canvas'
                    : 'border-line bg-surface text-ink hover:border-ink'
                }`}
              >
                <span className="mb-2 flex items-center justify-between">
                  <span
                    className={`font-mono text-[11px] font-bold uppercase ${
                      checked ? 'text-accent' : option.tagClass
                    }`}
                  >
                    {option.tag}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 rounded-full ${checked ? 'bg-accent' : 'bg-line'}`}
                  />
                </span>
                <span className="block font-display text-3xl font-extrabold uppercase">
                  {option.label}
                </span>
                <span className="mt-2.5 block space-y-1 text-xs opacity-90">
                  {option.points.map((point) => (
                    <span key={point} className="block">• {point}</span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div data-testid={testId} className={`${GLASS} max-w-[760px] space-y-4 p-4 sm:p-6`}>
      <div>
        <h2 className="font-display text-3xl font-extrabold uppercase leading-[0.95] sm:text-5xl">
          Pilih karaktermu &amp; masuk ruang 3D
        </h2>
        <p className="mt-1 text-xs text-ink-soft sm:text-sm">
          Karakter <em>low-poly rigged</em> yang kamu pilih akan berdiri di
          galeri di bawah dan menemani tur pamer.
        </p>
      </div>

      <div role="radiogroup" aria-label="Pilih karakter" className="grid grid-cols-3 gap-2 sm:gap-3">
        {AVATAR_PRESETS.map((preset) => {
          const checked = avatarPreset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={preset.label}
              onClick={() => onSelectAvatar(preset.id)}
              className={`flex flex-col items-center gap-1 rounded-xl border-[1.5px] px-2 py-2.5 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info sm:py-3 ${
                checked ? 'border-ink bg-surface' : 'border-line bg-muted hover:border-ink'
              }`}
            >
              <span className="flex items-center gap-1.5 sm:gap-2">
                <span
                  aria-hidden="true"
                  className="h-3 w-3.5 rounded-full border border-ink/25"
                  style={{ backgroundColor: preset.swatch }}
                />
                <span className="font-display text-lg font-extrabold uppercase leading-none sm:text-2xl">
                  {preset.label}
                </span>
              </span>
              <span className="hidden font-mono text-[10px] text-ink-soft sm:block">
                {AVATAR_ROLE[preset.id]}
              </span>
              {checked && (
                <span className="rounded bg-accent px-1.5 py-0.5 font-mono text-[10px] font-bold">
                  DIPILIH
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col justify-between gap-4 rounded-[10px] border border-line bg-surface p-4 sm:flex-row sm:items-center">
        <p className="flex items-center gap-2 text-xs text-ink-soft">
          <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full bg-success" />
          <span>Onboarding tampil sekali per perangkat.</span>
        </p>
        <Button
          className="shrink-0 px-7 py-3.5"
          disabled={selectedMode === null || isStarting}
          onClick={onStart}
        >
          Mulai Tur Pameran
          <span aria-hidden="true"> →</span>
        </Button>
      </div>
    </div>
  );
}

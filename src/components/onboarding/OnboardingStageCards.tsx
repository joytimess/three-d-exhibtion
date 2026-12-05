'use client';

import React from 'react';
import { Button } from '@/components/ui/Button';
import {
  AVATAR_PRESETS,
  type AvatarPresetId,
} from '@/lib/multiplayer/avatarPresets';
import type { OnboardingMode, OnboardingStage } from '@/lib/onboarding/stages';

export interface OnboardingStageCardsProps {
  stage: OnboardingStage;
  selectedMode: OnboardingMode | null;
  avatarPreset: AvatarPresetId;
  isStarting: boolean;
  onSelectMode(mode: OnboardingMode): void;
  onSelectAvatar(preset: AvatarPresetId): void;
  onStart(): void;
}

const MODE_OPTIONS: ReadonlyArray<{
  id: OnboardingMode;
  label: string;
  description: string;
}> = [
  {
    id: 'non-vr',
    label: 'Mode Non-VR',
    description: 'Desktop & ponsel — klik/ketuk untuk berjalan',
  },
  {
    id: 'vr',
    label: 'Mode VR Cardboard',
    description:
      'Pasang ponsel di Google Cardboard — arahkan pandangan untuk memilih',
  },
];

function Eyebrow({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <p className="font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
      {children}
    </p>
  );
}

export function OnboardingStageCards({
  stage,
  selectedMode,
  avatarPreset,
  isStarting,
  onSelectMode,
  onSelectAvatar,
  onStart,
}: OnboardingStageCardsProps): React.JSX.Element {
  return (
    <div
      className="w-full max-w-lg rounded-2xl border border-line bg-surface/95 p-6 text-ink shadow-xl sm:p-8"
      data-testid={`stage-card-${stage}`}
    >
      {stage === 0 && (
        <>
          <Eyebrow>00 · Pembukaan</Eyebrow>
          <h2 className="mt-2 font-display text-4xl font-bold uppercase leading-none tracking-tight sm:text-5xl">
            Gulir untuk membuka tirai
          </h2>
          <p className="mt-4 font-mono text-xs uppercase tracking-wider text-ink-soft">
            Gulir ke bawah
          </p>
        </>
      )}

      {stage === 1 && (
        <>
          <Eyebrow>01 · Selamat Datang</Eyebrow>
          <h2 className="mt-2 font-display text-4xl font-bold uppercase leading-none tracking-tight sm:text-5xl">
            Museum Animasi Pra-Sinema
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-ink-soft">
            Jelajahi 8 ruang dan 32 karya alat optik animasi — dari Thaumatrope
            hingga Phenakistoscope — dalam denah Layout C.
          </p>
        </>
      )}

      {stage === 2 && (
        <>
          <Eyebrow>02 · Mode Jelajah</Eyebrow>
          <h2 className="mt-2 font-display text-3xl font-bold uppercase leading-none tracking-tight sm:text-4xl">
            Pilih cara Anda menjelajah
          </h2>
          <div
            role="radiogroup"
            aria-label="Mode jelajah"
            className="mt-5 grid grid-cols-1 gap-3"
          >
            {MODE_OPTIONS.map((option) => {
              const checked = selectedMode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  onClick={() => onSelectMode(option.id)}
                  className={`rounded-xl border px-4 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    checked
                      ? 'border-ink bg-accent'
                      : 'border-line bg-canvas hover:border-ink'
                  }`}
                >
                  <span className="block text-sm font-bold">{option.label}</span>
                  <span className="mt-0.5 block text-xs text-ink-soft">
                    {option.description}
                  </span>
                </button>
              );
            })}
          </div>
          {selectedMode === null && (
            <p
              aria-live="polite"
              className="mt-4 font-mono text-xs uppercase tracking-wider text-ink-soft"
            >
              Pilih salah satu mode untuk melanjutkan
            </p>
          )}
        </>
      )}

      {stage === 3 && (
        <>
          <Eyebrow>03 · Karakter</Eyebrow>
          <h2 className="mt-2 font-display text-3xl font-bold uppercase leading-none tracking-tight sm:text-4xl">
            Pilih karakter Anda
          </h2>
          <div
            role="radiogroup"
            aria-label="Pilih karakter"
            className="mt-5 grid grid-cols-3 gap-2.5"
          >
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
                  className={`flex flex-col items-center gap-2 rounded-xl border px-2 py-3 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    checked
                      ? 'border-ink bg-accent'
                      : 'border-line bg-canvas hover:border-ink'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="h-9 w-9 rounded-full border border-ink/25"
                    style={{ backgroundColor: preset.swatch }}
                  />
                  <span className="text-xs font-semibold">{preset.label}</span>
                </button>
              );
            })}
          </div>
          <Button
            className="mt-6 w-full"
            disabled={selectedMode === null || isStarting}
            onClick={onStart}
          >
            Mulai Tur Pameran
          </Button>
        </>
      )}
    </div>
  );
}

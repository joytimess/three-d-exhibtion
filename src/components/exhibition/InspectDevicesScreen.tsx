'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  AVATAR_PRESETS,
  resolveAvatarPreset,
  type AvatarPresetId,
} from '@/lib/multiplayer/avatarPresets';
import { sanitizeNickname } from '@/lib/multiplayer/protocol';
import {
  detectDeviceCapabilities,
  type DeviceCapabilities,
} from '@/lib/vr/deviceCheck';
import { ReadinessPill } from './ReadinessPill';
import { enterExperience } from '@/lib/vr/enterExperience';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { useVrStore } from '@/stores/vrStore';

// R3F canvases must never render on the server.
const AvatarPreview3D = dynamic(
  () => import('@/components/exhibition/AvatarPreview3D'),
  { ssr: false }
);

export interface InspectDevicesScreenProps {
  initialNickname?: string;
  onEnter?: (mode: 'non-vr' | 'vr', nickname: string) => void;
}

export function InspectDevicesScreen({
  initialNickname,
  onEnter,
}: InspectDevicesScreenProps): React.JSX.Element {
  const [capabilities, setCapabilities] = useState<DeviceCapabilities | null>(
    null
  );
  const [nicknameInput, setNicknameInput] = useState<string>(() => {
    if (initialNickname) {
      return initialNickname;
    }
    const stored = useVrStore.getState().nickname;
    return stored && stored !== 'Tamu' ? stored : '';
  });
  const [selectedPreset, setSelectedPreset] = useState<AvatarPresetId>(() =>
    resolveAvatarPreset(
      useMultiplayerStore.getState().localPlayer?.avatarPreset
    ).id
  );
  const [isRequestingVr, setIsRequestingVr] = useState(false);

  const fallbackNotice = useVrStore((s) => s.fallbackNotice);
  const connectionStatus = useMultiplayerStore((s) => s.connectionStatus);

  useEffect(() => {
    setCapabilities(detectDeviceCapabilities());
  }, []);

  const webglReady = Boolean(capabilities?.webgl2);
  const vrReady = Boolean(
    capabilities?.webgl2 && capabilities?.hasDeviceOrientation
  );

  const handleEnterNonVr = () => {
    if (!webglReady || isRequestingVr) {
      return;
    }
    const resolvedNickname = sanitizeNickname(nicknameInput, 'Tamu');
    void enterExperience('non-vr', {
      nickname: resolvedNickname,
      avatarPreset: selectedPreset,
    });
    onEnter?.('non-vr', resolvedNickname);
  };

  const handleEnterVr = () => {
    if (!webglReady || isRequestingVr) {
      return;
    }
    const resolvedNickname = sanitizeNickname(nicknameInput, 'Tamu');
    // enterExperience requests gyroscope permission synchronously in this click stack.
    const entering = enterExperience('vr', {
      nickname: resolvedNickname,
      avatarPreset: selectedPreset,
    });
    setIsRequestingVr(true);
    void entering
      .then((enteredMode) => {
        onEnter?.(enteredMode, resolvedNickname);
      })
      .finally(() => setIsRequestingVr(false));
  };

  return (
    <section
      aria-label="Inspect Devices"
      className="flex min-h-screen w-full items-center justify-center bg-canvas px-4 py-8 text-ink"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-line bg-surface p-5 shadow-xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-3xl font-bold uppercase leading-none tracking-tight text-ink">
              Masuk Ruang Pameran
            </h1>
            <p className="mt-1.5 text-sm text-ink-soft">
              Masukkan nama tampilan, pilih karakter, lalu pilih mode kunjungan.
            </p>
          </div>
          <Link
            href="/"
            className="shrink-0 rounded-lg border border-line bg-muted px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-ink"
          >
            Beranda
          </Link>
        </div>

        <div className="mt-4">
          <ReadinessPill
            webgl2={capabilities ? capabilities.webgl2 : null}
            gyro={capabilities ? capabilities.hasDeviceOrientation : null}
            connection={connectionStatus}
            assets="ready"
          />
        </div>

        {/* WebGL 2.0 Fallback Banner */}
        {capabilities && !capabilities.webgl2 && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-danger bg-danger/10 p-4 text-sm text-ink"
          >
            <p className="font-semibold text-danger">
              Perangkat atau browser Anda belum mendukung WebGL 2.0.
            </p>
            <p className="mt-1 text-xs text-ink-soft">
              Gunakan Chrome, Edge, Firefox, atau Safari versi terbaru dengan
              akselerasi perangkat keras aktif untuk memasuki pameran 3D.
            </p>
          </div>
        )}

        {/* Fallback Notice from denied/unsupported gyro */}
        {fallbackNotice && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-warning bg-warning/20 px-4 py-3 text-xs font-medium text-ink"
          >
            {fallbackNotice}
          </div>
        )}

        {/* Nickname Input */}
        <div className="mt-5">
          <label
            htmlFor="inspect-nickname"
            className="block font-mono text-xs font-bold uppercase tracking-wider text-ink"
          >
            Nama Tampilan
          </label>
          <input
            id="inspect-nickname"
            type="text"
            maxLength={32}
            value={nicknameInput}
            onChange={(event) => setNicknameInput(event.target.value)}
            placeholder="Tamu"
            className="mt-2 w-full rounded-xl border border-line bg-canvas px-4 py-2.5 text-sm text-ink placeholder:text-ink-soft/50 focus:border-ink focus:outline-none"
          />
        </div>

        {/* Avatar cards: live 3D idle preview of each preset */}
        <div className="mt-4">
          <p className="block font-mono text-xs font-bold uppercase tracking-wider text-ink">
            Pilih Preset Avatar
          </p>
          <div
            role="group"
            aria-label="Pilih Preset Avatar"
            className="mt-2 grid w-full grid-cols-1 gap-3 sm:grid-cols-3"
          >
            {AVATAR_PRESETS.map((preset) => {
              const isSelected = selectedPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedPreset(preset.id)}
                  className={`group flex flex-row items-center gap-3 overflow-hidden rounded-xl border-[1.5px] p-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:flex-col sm:items-stretch sm:gap-2 ${
                    isSelected
                      ? 'border-ink bg-accent/40'
                      : 'border-line bg-canvas hover:border-ink'
                  }`}
                >
                  <div className="relative h-32 w-28 shrink-0 overflow-hidden rounded-lg bg-surface sm:h-52 sm:w-full">
                    <AvatarPreview3D modelUrl={preset.modelUrl} className="h-full w-full" />
                  </div>
                  <span className="flex flex-1 items-center justify-between gap-2 sm:px-1 sm:pb-1">
                    <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <span
                        aria-hidden="true"
                        className="h-4 w-4 rounded-full border border-ink/25"
                        style={{ backgroundColor: preset.swatch }}
                      />
                      {preset.label}
                    </span>
                    {isSelected && (
                      <span className="rounded bg-accent px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink">
                        DIPILIH
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Entry Mode Buttons (no pre-selection) */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={!webglReady || isRequestingVr}
            onClick={handleEnterNonVr}
            className="flex flex-col items-start rounded-xl border border-ink bg-ink px-4 py-3 text-left text-canvas transition hover:bg-ink-soft disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span className="text-sm font-bold">Mode Non-VR</span>
            <span className="mt-0.5 text-xs text-canvas/80">
              Klik lantai / geser kamera
            </span>
          </button>

          <button
            type="button"
            disabled={!vrReady || isRequestingVr}
            onClick={handleEnterVr}
            className="flex flex-col items-start rounded-xl border border-ink bg-accent px-4 py-3 text-left text-ink transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span className="text-sm font-bold">
              {isRequestingVr ? 'Meminta Izin Sensor...' : 'Mode VR Cardboard'}
            </span>
            <span className="mt-0.5 text-xs text-ink-soft">
              Split-screen stereo + Gaze Reticle
            </span>
          </button>
        </div>

        {capabilities && capabilities.webgl2 && !capabilities.hasDeviceOrientation && (
          <p className="mt-3 text-xs text-ink-soft">
            Sensor gyroscope tidak terdeteksi. Gunakan Mode Non-VR atau buka di
            smartphone dengan HTTPS untuk Mode VR Cardboard.
          </p>
        )}

        <p className="mt-4 text-center text-xs text-ink-soft">
          <Link
            href="/?replay=1"
            className="underline underline-offset-4 hover:text-ink"
          >
            Lihat panduan
          </Link>
        </p>
      </div>
    </section>
  );
}

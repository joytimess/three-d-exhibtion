'use client';

import React, { useEffect, useState } from 'react';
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
import {
  requestAppFullscreen,
  requestGyroscopePermission,
} from '@/lib/vr/sensors';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { useVrStore } from '@/stores/vrStore';

export interface InspectDevicesScreenProps {
  initialNickname?: string;
  onEnter?: (mode: 'non-vr' | 'vr', nickname: string) => void;
}

function createLocalPlayerId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `guest-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function syncIdentityToMultiplayer(
  nickname: string,
  avatarPreset: AvatarPresetId
): void {
  const mp = useMultiplayerStore.getState();
  const id = mp.localPlayer?.id ?? createLocalPlayerId();
  mp.setLocalPlayer({
    id,
    nickname,
    avatarPreset,
    state: 'idle',
    seatId: null,
  });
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
  const enterNonVr = useVrStore((s) => s.enterNonVr);
  const enterVr = useVrStore((s) => s.enterVr);
  const fallbackToNonVr = useVrStore((s) => s.fallbackToNonVr);
  const setGyroPermission = useVrStore((s) => s.setGyroPermission);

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
    syncIdentityToMultiplayer(resolvedNickname, selectedPreset);
    enterNonVr(resolvedNickname);
    onEnter?.('non-vr', resolvedNickname);
  };

  const handleEnterVr = async () => {
    if (!webglReady || isRequestingVr) {
      return;
    }

    // MUST invoke requestGyroscopePermission synchronously in the click call stack
    // before any await or state delay so iOS Safari preserves user-gesture activation.
    const permissionPromise = requestGyroscopePermission();
    setIsRequestingVr(true);

    try {
      const permission = await permissionPromise;
      const resolvedNickname = sanitizeNickname(nicknameInput, 'Tamu');
      setGyroPermission(permission);
      syncIdentityToMultiplayer(resolvedNickname, selectedPreset);

      if (permission === 'granted') {
        if (typeof document !== 'undefined' && document.documentElement) {
          await requestAppFullscreen(document.documentElement);
        }
        enterVr(resolvedNickname);
        onEnter?.('vr', resolvedNickname);
        return;
      }

      const reason =
        permission === 'denied'
          ? 'Izin sensor gerak ditolak — beralih ke Mode Non-VR'
          : 'Sensor gyroscope tidak tersedia — beralih ke Mode Non-VR';
      fallbackToNonVr(reason, resolvedNickname);
      onEnter?.('non-vr', resolvedNickname);
    } finally {
      setIsRequestingVr(false);
    }
  };

  return (
    <section
      aria-label="Inspect Devices"
      className="flex min-h-screen w-full items-center justify-center bg-canvas px-4 py-10 text-ink"
    >
      <div className="w-full max-w-xl rounded-2xl border border-line bg-surface p-6 shadow-xl sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
              Inspect Devices
            </p>
            <h1 className="mt-1 font-display text-3xl font-bold uppercase tracking-tight text-ink">
              Masuk Ruang Pameran 3D
            </h1>
            <p className="mt-1.5 text-sm text-ink-soft">
              Periksa dukungan perangkat Anda, masukkan nama tampilan, lalu pilih
              mode kunjungan.
            </p>
          </div>
          <Link
            href="/"
            className="shrink-0 rounded-lg border border-line bg-muted px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-ink"
          >
            Beranda
          </Link>
        </div>

        {/* Device Capability Diagnostics */}
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-line bg-canvas p-3">
            <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
              WebGL 2.0
            </p>
            <p
              className={`mt-1 text-sm font-semibold ${
                capabilities === null
                  ? 'text-ink-soft'
                  : capabilities.webgl2
                    ? 'text-success'
                    : 'text-danger'
              }`}
            >
              {capabilities === null
                ? 'Memeriksa...'
                : capabilities.webgl2
                  ? 'Didukung'
                  : 'Tidak Didukung'}
            </p>
          </div>

          <div className="rounded-xl border border-line bg-canvas p-3">
            <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
              Gyroscope (VR)
            </p>
            <p
              className={`mt-1 text-sm font-semibold ${
                capabilities === null
                  ? 'text-ink-soft'
                  : capabilities.hasDeviceOrientation
                    ? 'text-success'
                    : 'text-warning'
              }`}
            >
              {capabilities === null
                ? 'Memeriksa...'
                : capabilities.hasDeviceOrientation
                  ? capabilities.requiresIosOrientationPermission
                    ? 'Siap (Izin iOS)'
                    : 'Tersedia'
                  : 'Tidak Tersedia'}
            </p>
          </div>

          <div className="rounded-xl border border-line bg-canvas p-3">
            <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
              Koneksi HTTPS
            </p>
            <p
              className={`mt-1 text-sm font-semibold ${
                capabilities === null
                  ? 'text-ink-soft'
                  : capabilities.isHttpsOrLocalhost
                    ? 'text-success'
                    : 'text-warning'
              }`}
            >
              {capabilities === null
                ? 'Memeriksa...'
                : capabilities.isHttpsOrLocalhost
                  ? 'Aman'
                  : 'Butuh HTTPS'}
            </p>
          </div>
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
        <div className="mt-6">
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
          <p className="mt-1 text-xs text-ink-soft">
            Kosongkan untuk masuk sebagai &ldquo;Tamu&rdquo;.
          </p>
        </div>

        {/* 3 Low-Poly Avatar Preset Selector (FR-016) */}
        <div className="mt-5">
          <p className="block font-mono text-xs font-bold uppercase tracking-wider text-ink">
            Pilih Preset Avatar
          </p>
          <div
            role="group"
            aria-label="Pilih Preset Avatar"
            className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3"
          >
            {AVATAR_PRESETS.map((preset) => {
              const isSelected = selectedPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedPreset(preset.id)}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                    isSelected
                      ? 'border-ink bg-accent text-ink shadow-sm'
                      : 'border-line bg-canvas text-ink-soft hover:border-ink'
                  }`}
                >
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-ink/20"
                    style={{ backgroundColor: preset.bodyColor }}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: preset.accentColor }}
                    />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold">
                      {preset.label}
                    </span>
                    <span className="block text-[10px] capitalize text-ink-soft">
                      {preset.headShape}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Entry Mode Buttons */}
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={!webglReady || isRequestingVr}
            onClick={handleEnterNonVr}
            className="flex flex-col items-start rounded-xl border border-ink bg-ink px-4 py-3.5 text-left text-canvas transition hover:bg-ink-soft disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span className="text-sm font-bold">Mode Non-VR</span>
            <span className="mt-0.5 text-xs text-canvas/80">
              Klik lantai / geser kamera (Desktop &amp; HP)
            </span>
          </button>

          <button
            type="button"
            disabled={!vrReady || isRequestingVr}
            onClick={handleEnterVr}
            className="flex flex-col items-start rounded-xl border border-ink bg-accent px-4 py-3.5 text-left text-ink transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span className="text-sm font-bold">
              {isRequestingVr ? 'Meminta Izin Sensor...' : 'Mode VR Cardboard'}
            </span>
            <span className="mt-0.5 text-xs text-ink-soft">
              Split-screen stereo + Gaze Reticle 1,5s
            </span>
          </button>
        </div>

        {capabilities && capabilities.webgl2 && !capabilities.hasDeviceOrientation && (
          <p className="mt-3 text-center text-xs text-ink-soft">
            Sensor gyroscope tidak terdeteksi pada perangkat ini. Gunakan Mode
            Non-VR atau buka di smartphone dengan HTTPS untuk Mode VR Cardboard.
          </p>
        )}
      </div>
    </section>
  );
}

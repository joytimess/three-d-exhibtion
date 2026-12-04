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
      className="flex min-h-screen w-full items-center justify-center bg-slate-950 px-4 py-10 text-slate-100"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl backdrop-blur-md sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
              Inspect Devices
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
              Masuk Ruang Pameran 3D
            </h1>
            <p className="mt-1.5 text-sm text-slate-300">
              Periksa dukungan perangkat Anda, masukkan nama tampilan, lalu pilih
              mode kunjungan.
            </p>
          </div>
          <Link
            href="/"
            className="shrink-0 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-500 hover:text-white"
          >
            Beranda
          </Link>
        </div>

        {/* Device Capability Diagnostics */}
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3">
            <p className="text-[11px] uppercase tracking-wider text-slate-400">
              WebGL 2.0
            </p>
            <p
              className={`mt-1 text-sm font-semibold ${
                capabilities === null
                  ? 'text-slate-400'
                  : capabilities.webgl2
                    ? 'text-emerald-400'
                    : 'text-rose-400'
              }`}
            >
              {capabilities === null
                ? 'Memeriksa...'
                : capabilities.webgl2
                  ? 'Didukung'
                  : 'Tidak Didukung'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3">
            <p className="text-[11px] uppercase tracking-wider text-slate-400">
              Gyroscope (VR)
            </p>
            <p
              className={`mt-1 text-sm font-semibold ${
                capabilities === null
                  ? 'text-slate-400'
                  : capabilities.hasDeviceOrientation
                    ? 'text-emerald-400'
                    : 'text-amber-300'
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

          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3">
            <p className="text-[11px] uppercase tracking-wider text-slate-400">
              Koneksi HTTPS
            </p>
            <p
              className={`mt-1 text-sm font-semibold ${
                capabilities === null
                  ? 'text-slate-400'
                  : capabilities.isHttpsOrLocalhost
                    ? 'text-emerald-400'
                    : 'text-amber-300'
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
            className="mt-4 rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 text-sm text-rose-200"
          >
            <p className="font-semibold text-rose-300">
              Perangkat atau browser Anda belum mendukung WebGL 2.0.
            </p>
            <p className="mt-1 text-xs text-rose-200/80">
              Gunakan Chrome, Edge, Firefox, atau Safari versi terbaru dengan
              akselerasi perangkat keras aktif untuk memasuki pameran 3D.
            </p>
          </div>
        )}

        {/* Fallback Notice from denied/unsupported gyro */}
        {fallbackNotice && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-amber-500/40 bg-amber-950/40 px-4 py-3 text-xs font-medium text-amber-200"
          >
            {fallbackNotice}
          </div>
        )}

        {/* Nickname Input */}
        <div className="mt-6">
          <label
            htmlFor="inspect-nickname"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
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
            className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          <p className="mt-1 text-xs text-slate-400">
            Kosongkan untuk masuk sebagai &ldquo;Tamu&rdquo;.
          </p>
        </div>

        {/* 3 Low-Poly Avatar Preset Selector (FR-016) */}
        <div className="mt-5">
          <p className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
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
                      ? 'border-cyan-400 bg-slate-800/90 text-white shadow-md'
                      : 'border-slate-800 bg-slate-950/75 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/20"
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
                    <span className="block text-[10px] capitalize text-slate-400">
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
            className="flex flex-col items-start rounded-xl border border-cyan-500/50 bg-cyan-500 px-4 py-3.5 text-left text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span className="text-sm font-bold">Mode Non-VR</span>
            <span className="mt-0.5 text-xs text-slate-900/80">
              Klik lantai / geser kamera (Desktop &amp; HP)
            </span>
          </button>

          <button
            type="button"
            disabled={!vrReady || isRequestingVr}
            onClick={handleEnterVr}
            className="flex flex-col items-start rounded-xl border border-indigo-400/50 bg-indigo-600 px-4 py-3.5 text-left text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span className="text-sm font-bold">
              {isRequestingVr ? 'Meminta Izin Sensor...' : 'Mode VR Cardboard'}
            </span>
            <span className="mt-0.5 text-xs text-indigo-100/85">
              Split-screen stereo + Gaze Reticle 1,5s
            </span>
          </button>
        </div>

        {capabilities && capabilities.webgl2 && !capabilities.hasDeviceOrientation && (
          <p className="mt-3 text-center text-xs text-slate-400">
            Sensor gyroscope tidak terdeteksi pada perangkat ini. Gunakan Mode
            Non-VR atau buka di smartphone dengan HTTPS untuk Mode VR Cardboard.
          </p>
        )}
      </div>
    </section>
  );
}

import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as deviceCheck from '@/lib/vr/deviceCheck';
import * as sensors from '@/lib/vr/sensors';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { useVrStore } from '@/stores/vrStore';
import { InspectDevicesScreen } from '@/components/exhibition/InspectDevicesScreen';

describe('Phase 4 — InspectDevicesScreen', () => {
  beforeEach(() => {
    useVrStore.getState().reset();
    useMultiplayerStore.getState().reset();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('shows WebGL 2.0 fallback message and disables both entry buttons when webgl2 is false', () => {
    vi.spyOn(deviceCheck, 'detectDeviceCapabilities').mockReturnValue({
      webgl2: false,
      hasDeviceOrientation: true,
      requiresIosOrientationPermission: false,
      supportsFullscreen: true,
      supportsWakeLock: true,
      isHttpsOrLocalhost: true,
    });

    render(<InspectDevicesScreen />);

    expect(screen.getByRole('alert')).toHaveTextContent(/WebGL 2\.0/i);
    expect(
      screen.getByRole('button', { name: /Mode Non-VR/i })
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: /Mode VR Cardboard/i })
    ).toBeDisabled();
  });

  it('enables both Mode Non-VR and Mode VR Cardboard buttons when webgl2 and gyroscope are supported', () => {
    vi.spyOn(deviceCheck, 'detectDeviceCapabilities').mockReturnValue({
      webgl2: true,
      hasDeviceOrientation: true,
      requiresIosOrientationPermission: true,
      supportsFullscreen: true,
      supportsWakeLock: true,
      isHttpsOrLocalhost: true,
    });

    render(<InspectDevicesScreen />);

    expect(
      screen.getByRole('button', { name: /Mode Non-VR/i })
    ).toBeEnabled();
    expect(
      screen.getByRole('button', { name: /Mode VR Cardboard/i })
    ).toBeEnabled();
  });

  it('calls requestGyroscopePermission directly on VR button click and falls back to Non-VR with notice when denied', async () => {
    vi.spyOn(deviceCheck, 'detectDeviceCapabilities').mockReturnValue({
      webgl2: true,
      hasDeviceOrientation: true,
      requiresIosOrientationPermission: true,
      supportsFullscreen: true,
      supportsWakeLock: true,
      isHttpsOrLocalhost: true,
    });
    const gyroSpy = vi
      .spyOn(sensors, 'requestGyroscopePermission')
      .mockResolvedValue('denied');
    const onEnter = vi.fn();

    render(<InspectDevicesScreen onEnter={onEnter} />);

    const vrButton = screen.getByRole('button', { name: /Mode VR Cardboard/i });
    fireEvent.click(vrButton);

    // Must be called synchronously in the click event handler
    expect(gyroSpy).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(useVrStore.getState().mode).toBe('non-vr');
    });

    expect(useVrStore.getState().gyroPermission).toBe('denied');
    expect(useVrStore.getState().fallbackNotice).toMatch(/ditolak/i);
    expect(screen.getByRole('status')).toHaveTextContent(/Non-VR/i);
    expect(onEnter).toHaveBeenCalledWith('non-vr', 'Tamu');
  });

  it('enters VR mode and requests fullscreen when gyroscope permission is granted', async () => {
    vi.spyOn(deviceCheck, 'detectDeviceCapabilities').mockReturnValue({
      webgl2: true,
      hasDeviceOrientation: true,
      requiresIosOrientationPermission: true,
      supportsFullscreen: true,
      supportsWakeLock: true,
      isHttpsOrLocalhost: true,
    });
    vi.spyOn(sensors, 'requestGyroscopePermission').mockResolvedValue('granted');
    const fullscreenSpy = vi
      .spyOn(sensors, 'requestAppFullscreen')
      .mockResolvedValue(true);
    const onEnter = vi.fn();

    render(<InspectDevicesScreen onEnter={onEnter} />);

    const input = screen.getByLabelText(/Nama Tampilan/i);
    fireEvent.change(input, { target: { value: '  Alya VR  ' } });
    fireEvent.click(screen.getByRole('button', { name: /Mode VR Cardboard/i }));

    await waitFor(() => {
      expect(useVrStore.getState().mode).toBe('vr');
    });

    expect(fullscreenSpy).toHaveBeenCalledTimes(1);
    expect(useVrStore.getState().nickname).toBe('Alya VR');
    expect(useMultiplayerStore.getState().localPlayer?.nickname).toBe('Alya VR');
    expect(onEnter).toHaveBeenCalledWith('vr', 'Alya VR');
  });

  it('applies trimmed nickname to vrStore and multiplayerStore, falling back to "Tamu" when empty', () => {
    vi.spyOn(deviceCheck, 'detectDeviceCapabilities').mockReturnValue({
      webgl2: true,
      hasDeviceOrientation: false,
      requiresIosOrientationPermission: false,
      supportsFullscreen: true,
      supportsWakeLock: false,
      isHttpsOrLocalhost: true,
    });
    const onEnter = vi.fn();

    render(<InspectDevicesScreen onEnter={onEnter} />);

    const input = screen.getByLabelText(/Nama Tampilan/i);
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /Mode Non-VR/i }));

    expect(useVrStore.getState().mode).toBe('non-vr');
    expect(useVrStore.getState().nickname).toBe('Tamu');
    expect(useMultiplayerStore.getState().localPlayer?.nickname).toBe('Tamu');
    expect(onEnter).toHaveBeenCalledWith('non-vr', 'Tamu');
  });
});

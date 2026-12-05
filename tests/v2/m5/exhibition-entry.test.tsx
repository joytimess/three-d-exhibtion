import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ReadinessPill } from '@/components/exhibition/ReadinessPill';
import { ExhibitionAlerts } from '@/components/exhibition/ExhibitionAlerts';
import { InspectDevicesScreen } from '@/components/exhibition/InspectDevicesScreen';
import { computeExhibitionAlerts } from '@/lib/exhibition/alerts';
import * as deviceCheck from '@/lib/vr/deviceCheck';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { useVrStore } from '@/stores/vrStore';

afterEach(() => cleanup());

describe('M5.5 ReadinessPill states', () => {
  it.each([
    [{ webgl2: true, gyro: true, connection: 'connected', assets: 'ready' }, 'Sistem Siap', 'bg-success'],
    [{ webgl2: true, gyro: true, connection: 'connecting', assets: 'ready' }, 'Menyiapkan…', 'bg-info'],
    [{ webgl2: true, gyro: true, connection: 'connected', assets: 'loading' }, 'Menyiapkan…', 'bg-info'],
    [{ webgl2: true, gyro: false, connection: 'connected', assets: 'ready' }, 'VR tidak tersedia', 'bg-warning'],
    [{ webgl2: false, gyro: false, connection: 'connected', assets: 'ready' }, 'Perangkat tidak didukung', 'bg-danger'],
    [{ webgl2: true, gyro: true, connection: 'connected', assets: 'error' }, 'Aset gagal dimuat', 'bg-danger'],
    [{ webgl2: true, gyro: true, connection: 'disconnected', assets: 'ready' }, 'Sistem Siap', 'bg-success'],
    [{ webgl2: null, gyro: null, connection: 'disconnected', assets: 'ready' }, 'Menyiapkan…', 'bg-info'],
  ] as const)('%j → %s (%s)', (props, label, toneClass) => {
    render(<ReadinessPill {...props} />);
    const pill = screen.getByTestId('readiness-pill');
    expect(pill).toHaveTextContent(label);
    expect(screen.getByTestId('readiness-dot').className).toContain(toneClass);
    expect(pill.getAttribute('title')).toMatch(/WebGL 2/);
  });
});

describe('M5.5 pre-entry screen', () => {
  beforeEach(() => {
    useVrStore.getState().reset();
    useMultiplayerStore.getState().reset();
    vi.spyOn(deviceCheck, 'detectDeviceCapabilities').mockReturnValue({
      webgl2: true,
      hasDeviceOrientation: true,
      requiresIosOrientationPermission: false,
      supportsFullscreen: true,
      supportsWakeLock: true,
      isHttpsOrLocalhost: true,
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('shows the readiness pill, has no pre-selected mode and links to the guide replay', () => {
    render(<InspectDevicesScreen />);
    expect(screen.getByTestId('readiness-pill')).toHaveTextContent('Sistem Siap');
    for (const name of [/Mode Non-VR/, /Mode VR Cardboard/]) {
      const btn = screen.getByRole('button', { name });
      expect(btn).not.toHaveAttribute('aria-pressed', 'true');
    }
    expect(useVrStore.getState().mode).toBe('select');
    expect(screen.getByRole('link', { name: 'Lihat panduan' })).toHaveAttribute('href', '/?replay=1');
  });

  it('renders the three avatar chips', () => {
    render(<InspectDevicesScreen />);
    for (const label of ['Terracotta', 'Sage', 'Charcoal']) {
      expect(screen.getByRole('button', { name: new RegExp(label) })).toBeInTheDocument();
    }
  });
});

describe('M5.5 alerts', () => {
  const published = [
    { id: 'b1', slot_index: 0 },
    { id: 'b2', slot_index: 1 },
    { id: 'b3', slot_index: 2 },
  ];

  it('deep link to an id not in published booths warns and lands in Lobi', () => {
    expect(computeExhibitionAlerts({ initialBoothId: 'draft-x', booths: published, anchoredSlots: [0, 1, 2], failedBoothIds: [] })).toEqual({
      deepLinkMissing: true,
      badBoothCount: 0,
    });
    render(<ExhibitionAlerts deepLinkMissing badBoothCount={0} />);
    expect(
      screen.getByText('Karya pada tautan belum tayang atau tidak ditemukan — Anda ditempatkan di Lobi.')
    ).toBeInTheDocument();
  });

  it('valid deep link raises no warning', () => {
    expect(computeExhibitionAlerts({ initialBoothId: 'b2', booths: published, anchoredSlots: [0, 1, 2], failedBoothIds: [] }).deepLinkMissing).toBe(false);
    expect(computeExhibitionAlerts({ initialBoothId: null, booths: published, anchoredSlots: [0, 1, 2], failedBoothIds: [] }).deepLinkMissing).toBe(false);
  });

  it('counts failed + anchorless booths once each', () => {
    const result = computeExhibitionAlerts({
      initialBoothId: null,
      booths: published,
      anchoredSlots: [0, 1],
      failedBoothIds: ['b1', 'b3'],
    });
    expect(result.badBoothCount).toBe(2);
    render(<ExhibitionAlerts deepLinkMissing={false} badBoothCount={2} />);
    expect(screen.getByText('2 karya gagal dimuat dan disembunyikan sementara.')).toBeInTheDocument();
  });

  it('does not count anchorless booths before anchors are known', () => {
    expect(
      computeExhibitionAlerts({ initialBoothId: null, booths: published, anchoredSlots: [], failedBoothIds: [] }).badBoothCount
    ).toBe(0);
  });

  it('banners are dismissible and render nothing when clean', () => {
    const { container, rerender } = render(<ExhibitionAlerts deepLinkMissing={false} badBoothCount={0} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<ExhibitionAlerts deepLinkMissing={false} badBoothCount={1} />);
    fireEvent.click(screen.getByRole('button', { name: /Tutup/ }));
    expect(screen.queryByText(/gagal dimuat/)).toBeNull();
  });
});

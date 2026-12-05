import { beforeEach, describe, expect, it, vi } from 'vitest';

const requestGyroscopePermission = vi.fn();
const requestAppFullscreen = vi.fn();

vi.mock('@/lib/vr/sensors', () => ({
  requestGyroscopePermission: (...args: unknown[]) =>
    requestGyroscopePermission(...args),
  requestAppFullscreen: (...args: unknown[]) => requestAppFullscreen(...args),
}));

import { enterExperience } from '@/lib/vr/enterExperience';
import { useVrStore } from '@/stores/vrStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';

describe('M5.3 enterExperience', () => {
  beforeEach(() => {
    requestGyroscopePermission.mockReset();
    requestAppFullscreen.mockReset().mockResolvedValue(undefined);
    useVrStore.getState().reset();
    useMultiplayerStore.getState().reset();
  });

  it('requests gyro permission before any await for vr', async () => {
    requestGyroscopePermission.mockResolvedValue('granted');
    const promise = enterExperience('vr', {
      nickname: 'Tamu',
      avatarPreset: 'sage',
    });
    // Synchronously after the call (no microtask flush) permission must be requested.
    expect(requestGyroscopePermission).toHaveBeenCalledTimes(1);
    await expect(promise).resolves.toBe('vr');
    expect(useVrStore.getState().mode).toBe('vr');
    expect(useMultiplayerStore.getState().localPlayer?.avatarPreset).toBe('sage');
  });

  it('falls back to non-vr on denied with Indonesian reason', async () => {
    requestGyroscopePermission.mockResolvedValue('denied');
    const result = await enterExperience('vr', {
      nickname: 'Tamu',
      avatarPreset: 'terracotta',
    });
    expect(result).toBe('non-vr');
    expect(useVrStore.getState().mode).toBe('non-vr');
    expect(useVrStore.getState().fallbackNotice).toBe(
      'Izin sensor gerak ditolak — beralih ke Mode Non-VR'
    );
  });

  it('falls back with unavailable reason when sensor missing', async () => {
    requestGyroscopePermission.mockResolvedValue('unsupported');
    await enterExperience('vr', { nickname: 'Tamu', avatarPreset: 'charcoal' });
    expect(useVrStore.getState().fallbackNotice).toBe(
      'Sensor gyroscope tidak tersedia — beralih ke Mode Non-VR'
    );
  });

  it('non-vr never requests gyro permission', async () => {
    const result = await enterExperience('non-vr', {
      nickname: 'Budi',
      avatarPreset: 'terracotta',
    });
    expect(result).toBe('non-vr');
    expect(requestGyroscopePermission).not.toHaveBeenCalled();
    expect(useVrStore.getState().nickname).toBe('Budi');
  });
});

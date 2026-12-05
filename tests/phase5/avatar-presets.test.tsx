import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { detectCapabilitiesMock } = vi.hoisted(() => ({
  detectCapabilitiesMock: vi.fn(),
}));

vi.mock('@/lib/vr/deviceCheck', () => ({
  detectDeviceCapabilities: detectCapabilitiesMock,
}));

vi.mock('@/lib/vr/sensors', () => ({
  requestGyroscopePermission: vi.fn().mockResolvedValue('granted'),
  requestAppFullscreen: vi.fn().mockResolvedValue(true),
}));

import {
  AVATAR_PRESETS,
  DEFAULT_AVATAR_PRESET_ID,
  resolveAvatarPreset,
} from '@/lib/multiplayer/avatarPresets';
import { InspectDevicesScreen } from '@/components/exhibition/InspectDevicesScreen';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { useVrStore } from '@/stores/vrStore';

describe('Phase 5 Task 5 (v2): 3 selectable rigged low-poly avatar presets synced via Presence (FR-016)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useMultiplayerStore.getState().reset();
    useVrStore.getState().reset();
    detectCapabilitiesMock.mockReturnValue({
      webgl2: true,
      hasDeviceOrientation: true,
      requiresIosOrientationPermission: false,
      isHttpsOrLocalhost: true,
    });
  });

  it('defines exactly 3 unique rigged avatar presets with modelUrls and swatches', () => {
    expect(AVATAR_PRESETS).toHaveLength(3);
    const ids = AVATAR_PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(3);
    expect(ids).toEqual(['terracotta', 'sage', 'charcoal']);
    for (const preset of AVATAR_PRESETS) {
      expect(preset.modelUrl).toMatch(/^\/models\/avatars\/avatar_\d{2}_.+\.glb$/);
      expect(preset.swatch).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });

  it('resolves valid presets, legacy aliases, and falls back safely to terracotta for unknown/corrupt/prototype inputs', () => {
    expect(resolveAvatarPreset('sage').id).toBe('sage');
    expect(resolveAvatarPreset('amber-curator').id).toBe('sage');
    expect(resolveAvatarPreset('charcoal').id).toBe('charcoal');
    expect(resolveAvatarPreset('violet-maker').id).toBe('charcoal');
    expect(resolveAvatarPreset('cyan-explorer').id).toBe('terracotta');
    expect(resolveAvatarPreset('unknown-999').id).toBe(DEFAULT_AVATAR_PRESET_ID);
    expect(resolveAvatarPreset('constructor').id).toBe(DEFAULT_AVATAR_PRESET_ID);
    expect(resolveAvatarPreset('__proto__').id).toBe(DEFAULT_AVATAR_PRESET_ID);
    expect(resolveAvatarPreset(undefined).id).toBe(DEFAULT_AVATAR_PRESET_ID);
    expect(resolveAvatarPreset(null).id).toBe(DEFAULT_AVATAR_PRESET_ID);
  });

  it('stores the user-selected avatar preset into multiplayerStore.localPlayer on entry', () => {
    render(React.createElement(InspectDevicesScreen));

    const charcoalBtn = screen.getByRole('button', { name: /charcoal/i });
    fireEvent.click(charcoalBtn);
    expect(charcoalBtn).toHaveAttribute('aria-pressed', 'true');

    const nonVrBtn = screen.getByRole('button', { name: /mode non-vr/i });
    fireEvent.click(nonVrBtn);

    const localPlayer = useMultiplayerStore.getState().localPlayer;
    expect(localPlayer).not.toBeNull();
    expect(localPlayer?.avatarPreset).toBe('charcoal');
  });

  it('preserves canonical avatarPreset in multiplayerStore when syncing remote Presence payloads', () => {
    const store = useMultiplayerStore.getState();
    store.syncPresenceIds(['peer-1', 'peer-bad'], {
      'peer-1': {
        id: 'peer-1',
        nickname: 'Kurator',
        avatarPreset: 'sage',
        x: 0,
        y: 1.6,
        z: -3,
        yaw: 0,
        state: 'idle',
      },
      'peer-bad': {
        id: 'peer-bad',
        nickname: 'Unknown',
        avatarPreset: 'corrupt-preset-xyz',
        x: 1,
        y: 1.6,
        z: -3,
        yaw: 0,
        state: 'idle',
      },
    });

    const remotes = useMultiplayerStore.getState().remotePlayers;
    expect(remotes['peer-1']?.pose.avatarPreset).toBe('sage');
    expect(remotes['peer-bad']?.pose.avatarPreset).toBe('terracotta');
  });
});

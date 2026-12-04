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

describe('Phase 5 Task 5: 3 selectable low-poly avatar presets synced via Presence (FR-016)', () => {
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

  it('defines exactly 3 unique avatar presets with distinct headShape and colors', () => {
    expect(AVATAR_PRESETS).toHaveLength(3);
    const ids = AVATAR_PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(3);
    expect(ids).toEqual(['cyan-explorer', 'amber-curator', 'violet-maker']);

    const shapes = new Set(AVATAR_PRESETS.map((p) => p.headShape));
    expect(shapes).toEqual(new Set(['sphere', 'octahedron', 'box']));
  });

  it('resolves valid presets and falls back safely to cyan-explorer for unknown/corrupt/prototype inputs (Review Focus #5)', () => {
    const amber = resolveAvatarPreset('amber-curator');
    expect(amber.id).toBe('amber-curator');
    expect(amber.headShape).toBe('octahedron');
    expect(amber.bodyColor).toBeTruthy();
    expect(amber.accentColor).toBeTruthy();

    expect(resolveAvatarPreset('violet-maker').id).toBe('violet-maker');
    expect(resolveAvatarPreset('unknown-999').id).toBe(DEFAULT_AVATAR_PRESET_ID);
    expect(resolveAvatarPreset('constructor').id).toBe(DEFAULT_AVATAR_PRESET_ID);
    expect(resolveAvatarPreset('__proto__').id).toBe(DEFAULT_AVATAR_PRESET_ID);
    expect(resolveAvatarPreset(undefined).id).toBe(DEFAULT_AVATAR_PRESET_ID);
    expect(resolveAvatarPreset(null).id).toBe(DEFAULT_AVATAR_PRESET_ID);
  });

  it('stores the user-selected avatar preset into multiplayerStore.localPlayer on entry', () => {
    render(React.createElement(InspectDevicesScreen));

    const violetBtn = screen.getByRole('button', { name: /violet maker/i });
    fireEvent.click(violetBtn);
    expect(violetBtn).toHaveAttribute('aria-pressed', 'true');

    const nonVrBtn = screen.getByRole('button', { name: /mode non-vr/i });
    fireEvent.click(nonVrBtn);

    const localPlayer = useMultiplayerStore.getState().localPlayer;
    expect(localPlayer).not.toBeNull();
    expect(localPlayer?.avatarPreset).toBe('violet-maker');
  });

  it('preserves canonical avatarPreset in multiplayerStore when syncing remote Presence payloads', () => {
    const store = useMultiplayerStore.getState();
    store.syncPresenceIds(['peer-1', 'peer-bad'], {
      'peer-1': {
        id: 'peer-1',
        nickname: 'Kurator',
        avatarPreset: 'amber-curator',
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
    expect(remotes['peer-1']?.pose.avatarPreset).toBe('amber-curator');
    expect(remotes['peer-bad']?.pose.avatarPreset).toBe('cyan-explorer');
  });
});

import type { AvatarPresetId } from '@/lib/multiplayer/avatarPresets';
import { sanitizeNickname } from '@/lib/multiplayer/protocol';
import { requestAppFullscreen, requestGyroscopePermission } from '@/lib/vr/sensors';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { useVrStore } from '@/stores/vrStore';

export type ExperienceMode = 'non-vr' | 'vr';

export interface EnterExperienceOptions {
  nickname: string;
  avatarPreset: AvatarPresetId;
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

/**
 * Shared entry used by onboarding and the pre-entry screen.
 * MUST be called synchronously from a click handler: for VR the gyroscope
 * permission is requested before any await so iOS Safari keeps user activation.
 */
export function enterExperience(
  mode: ExperienceMode,
  opts: EnterExperienceOptions
): Promise<ExperienceMode> {
  const nickname = sanitizeNickname(opts.nickname, 'Tamu');
  const vr = useVrStore.getState();

  if (mode === 'non-vr') {
    syncIdentityToMultiplayer(nickname, opts.avatarPreset);
    vr.enterNonVr(nickname);
    return Promise.resolve('non-vr');
  }

  const permissionPromise = requestGyroscopePermission();
  return (async () => {
    const permission = await permissionPromise;
    const store = useVrStore.getState();
    store.setGyroPermission(permission);
    syncIdentityToMultiplayer(nickname, opts.avatarPreset);

    if (permission === 'granted') {
      if (typeof document !== 'undefined' && document.documentElement) {
        await requestAppFullscreen(document.documentElement);
      }
      store.enterVr(nickname);
      return 'vr' as const;
    }

    const reason =
      permission === 'denied'
        ? 'Izin sensor gerak ditolak — beralih ke Mode Non-VR'
        : 'Sensor gyroscope tidak tersedia — beralih ke Mode Non-VR';
    store.fallbackToNonVr(reason, nickname);
    return 'non-vr' as const;
  })();
}

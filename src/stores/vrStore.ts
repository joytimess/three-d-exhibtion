import { create } from 'zustand';
import { sanitizeNickname } from '@/lib/multiplayer/protocol';
import type { GyroPermissionResult } from '@/lib/vr/sensors';

export type ExperienceMode = 'select' | 'non-vr' | 'vr';
export type GyroPermissionState = 'unknown' | GyroPermissionResult;

export interface VrPendingTeleport {
  position: [number, number, number];
  yaw?: number;
  token: number;
}

export interface VrStoreState {
  mode: ExperienceMode;
  nickname: string;
  gyroPermission: GyroPermissionState;
  fallbackNotice: string | null;
  teleportFadeOpacity: number;
  pendingTeleport: VrPendingTeleport | null;
  vrPosterBoothId: string | null;
  vrInspectBoothId: string | null;
  vrQuickChatOpen: boolean;
  setNickname: (nickname: string) => void;
  setGyroPermission: (permission: GyroPermissionState) => void;
  setFallbackNotice: (notice: string | null) => void;
  enterNonVr: (nickname?: string) => void;
  enterVr: (nickname?: string) => void;
  fallbackToNonVr: (reason: string, nickname?: string) => void;
  exitToSelect: () => void;
  setTeleportFade: (opacity: number) => void;
  requestVrTeleport: (
    position: [number, number, number],
    yaw?: number
  ) => void;
  clearVrTeleport: () => void;
  openVrPoster: (boothId: string) => void;
  openVrInspect: (boothId: string) => void;
  closeVrPanels: () => void;
  toggleVrQuickChat: () => void;
  setVrQuickChatOpen: (open: boolean) => void;
  reset: () => void;
}

let teleportTokenCounter = 0;

function resolveNickname(raw: string | undefined, current: string): string {
  if (raw === undefined) {
    return sanitizeNickname(current, 'Tamu');
  }
  return sanitizeNickname(raw, 'Tamu');
}

export const useVrStore = create<VrStoreState>((set, get) => ({
  mode: 'select',
  nickname: 'Tamu',
  gyroPermission: 'unknown',
  fallbackNotice: null,
  teleportFadeOpacity: 0,
  pendingTeleport: null,
  vrPosterBoothId: null,
  vrInspectBoothId: null,
  vrQuickChatOpen: false,

  setNickname: (nickname) => {
    set({ nickname: sanitizeNickname(nickname, 'Tamu') });
  },

  setGyroPermission: (gyroPermission) => {
    set({ gyroPermission });
  },

  setFallbackNotice: (fallbackNotice) => {
    set({ fallbackNotice });
  },

  enterNonVr: (nickname) => {
    set({
      mode: 'non-vr',
      nickname: resolveNickname(nickname, get().nickname),
      fallbackNotice: null,
      teleportFadeOpacity: 0,
      pendingTeleport: null,
      vrPosterBoothId: null,
      vrInspectBoothId: null,
      vrQuickChatOpen: false,
    });
  },

  enterVr: (nickname) => {
    set({
      mode: 'vr',
      nickname: resolveNickname(nickname, get().nickname),
      fallbackNotice: null,
      teleportFadeOpacity: 0,
      pendingTeleport: null,
      vrPosterBoothId: null,
      vrInspectBoothId: null,
      vrQuickChatOpen: false,
    });
  },

  fallbackToNonVr: (reason, nickname) => {
    set({
      mode: 'non-vr',
      nickname: resolveNickname(nickname, get().nickname),
      fallbackNotice: reason,
      teleportFadeOpacity: 0,
      pendingTeleport: null,
      vrPosterBoothId: null,
      vrInspectBoothId: null,
      vrQuickChatOpen: false,
    });
  },

  exitToSelect: () => {
    set({
      mode: 'select',
      teleportFadeOpacity: 0,
      pendingTeleport: null,
      vrPosterBoothId: null,
      vrInspectBoothId: null,
      vrQuickChatOpen: false,
    });
  },

  setTeleportFade: (opacity) => {
    const safeOpacity = Number.isFinite(opacity)
      ? Math.min(1, Math.max(0, opacity))
      : 0;
    set({ teleportFadeOpacity: safeOpacity });
  },

  requestVrTeleport: (position, yaw) => {
    teleportTokenCounter += 1;
    set({
      pendingTeleport: {
        position: [position[0], position[1], position[2]],
        yaw,
        token: teleportTokenCounter,
      },
    });
  },

  clearVrTeleport: () => {
    set({ pendingTeleport: null });
  },

  openVrPoster: (boothId) => {
    set({
      vrPosterBoothId: boothId,
      vrInspectBoothId: null,
      vrQuickChatOpen: false,
    });
  },

  openVrInspect: (boothId) => {
    set({
      vrInspectBoothId: boothId,
      vrPosterBoothId: null,
      vrQuickChatOpen: false,
    });
  },

  closeVrPanels: () => {
    set({
      vrPosterBoothId: null,
      vrInspectBoothId: null,
      vrQuickChatOpen: false,
    });
  },

  toggleVrQuickChat: () => {
    set((state) => ({
      vrQuickChatOpen: !state.vrQuickChatOpen,
    }));
  },

  setVrQuickChatOpen: (open) => {
    set({ vrQuickChatOpen: open });
  },

  reset: () => {
    set({
      mode: 'select',
      nickname: 'Tamu',
      gyroPermission: 'unknown',
      fallbackNotice: null,
      teleportFadeOpacity: 0,
      pendingTeleport: null,
      vrPosterBoothId: null,
      vrInspectBoothId: null,
      vrQuickChatOpen: false,
    });
  },
}));

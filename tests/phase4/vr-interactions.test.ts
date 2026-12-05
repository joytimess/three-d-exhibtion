import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import * as THREE from 'three';

const nonVrControlsSpy = vi.fn();
const vrStereoSpy = vi.fn();
const gazeReticleSpy = vi.fn();
const vrWorldPanelsSpy = vi.fn();
const sofaInteractionSpy = vi.fn();

vi.mock('@react-three/fiber', () => ({
  useFrame: () => {},
  useThree: () => ({ camera: new THREE.PerspectiveCamera() }),
}));

vi.mock('@react-three/drei', () => ({
  Text: () => null,
  useGLTF: Object.assign(() => ({ scene: new THREE.Group(), animations: [] }), {
    preload: vi.fn(),
  }),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock('@/components/three/LayoutCArchitecture', () => ({
  LayoutCArchitecture: () =>
    React.createElement('div', { 'data-testid': 'layout-c-architecture' }),
}));

vi.mock('@/components/three/SceneLoader', () => ({
  SceneLoader: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('div', { 'data-testid': 'scene-loader' }, children),
}));

vi.mock('@/components/three/GreyboxArchitecture', () => ({
  GreyboxArchitecture: () =>
    React.createElement('div', { 'data-testid': 'greybox-architecture' }),
}));

vi.mock('@/components/three/BoothSlot', () => ({
  BoothSlot: () => React.createElement('div', { 'data-testid': 'booth-slot' }),
}));

vi.mock('@/components/three/RiggedAvatar', () => ({
  RemoteAvatarsLayer: () =>
    React.createElement('div', { 'data-testid': 'remote-avatars' }),
}));

vi.mock('@/components/three/NonVrControls', () => ({
  NonVrControls: (props: Record<string, unknown>) => {
    nonVrControlsSpy(props);
    return React.createElement('div', { 'data-testid': 'non-vr-controls' });
  },
}));

vi.mock('@/components/three/SofaInteraction', () => ({
  SofaInteraction: (props: Record<string, unknown>) => {
    sofaInteractionSpy(props);
    return React.createElement('div', { 'data-testid': 'sofa-interaction' });
  },
}));

vi.mock('@/components/three/VrStereoRenderer', () => ({
  VrStereoRenderer: (props: Record<string, unknown>) => {
    vrStereoSpy(props);
    return React.createElement('div', {
      'data-testid': 'vr-stereo-renderer',
      'data-active': String(Boolean(props.active)),
    });
  },
}));

vi.mock('@/components/three/GazeReticle', () => ({
  GazeReticle: (props: Record<string, unknown>) => {
    gazeReticleSpy(props);
    return React.createElement('div', {
      'data-testid': 'gaze-reticle',
      'data-active': String(Boolean(props.active)),
    });
  },
}));

vi.mock('@/components/exhibition/PosterInspectModal', () => ({
  PosterInspectModal: () =>
    React.createElement('div', { 'data-testid': 'poster-inspect-modal' }),
}));

vi.mock('@/components/exhibition/Inspect3DModal', () => ({
  Inspect3DModal: () =>
    React.createElement('div', { 'data-testid': 'inspect-3d-modal' }),
}));

vi.mock('@/components/exhibition/ChatHud2D', () => ({
  ChatHud2D: () => React.createElement('div', { 'data-testid': 'chat-hud-2d' }),
}));

vi.mock('@/lib/multiplayer/realtimeClient', () => ({
  ExhibitionRealtimeClient: class MockRealtimeClient {
    connect = vi.fn();
    disconnect = vi.fn();
    broadcastPose = vi.fn();
    updatePresenceState = vi.fn();
    sendChat = vi.fn((text: string) => {
      const mp = useMultiplayerStore.getState();
      const local = mp.localPlayer;
      if (!local) return false;
      return mp.receiveChatMessage({
        id: `test-${Date.now()}`,
        senderId: local.id,
        senderName: local.nickname,
        text,
        sentAt: Date.now(),
      });
    });
  },
}));

vi.mock('@/components/three/VrWorldPanels', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/components/three/VrWorldPanels')>();
  return {
    ...actual,
    VrWorldPanels: (props: {
      onSendQuickChat: (msg: string) => void;
      onStandUp: () => void;
    }) => {
      vrWorldPanelsSpy(props);
      return React.createElement('div', { 'data-testid': 'vr-world-panels' });
    },
  };
});

import {
  VR_QUICK_CHAT_PRESETS,
  parseVrGazeTarget,
} from '@/components/three/VrWorldPanels';
import { ExhibitionExperience } from '@/components/exhibition/ExhibitionExperience';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { useVrStore } from '@/stores/vrStore';
import type { BoothWithCategory } from '@/types/database';

const SAMPLE_BOOTH: BoothWithCategory = {
  id: 'booth-1',
  owner_id: 'owner-1',
  title: 'Phenakistoscope',
  description: 'Alat animasi optik klasik.',
  category_id: 'cat-6',
  category: { id: 'cat-6', slug: 'phenakistoscope', name: 'Phenakistoscope' },
  model_url: 'https://example.com/model.glb',
  poster_url: 'https://example.com/poster.webp',
  interaction_type: 'axis_spin',
  spin_axis: 'y',
  default_rpm: 30,
  max_rpm: 120,
  status: 'published',
  slot_index: 0,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

describe('Phase 4 — VR Gaze Target Parser & 3D World Mode Isolation', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      getExtension: vi.fn().mockReturnValue({ loseContext: vi.fn() }),
    } as never);
    nonVrControlsSpy.mockClear();
    vrStereoSpy.mockClear();
    gazeReticleSpy.mockClear();
    vrWorldPanelsSpy.mockClear();
    sofaInteractionSpy.mockClear();
    useVrStore.getState().reset();
    useMultiplayerStore.getState().reset();
    useExhibitionStore.getState().setBooths([SAMPLE_BOOTH]);
    useExhibitionStore.getState().closeInspection();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  describe('parseVrGazeTarget', () => {
    it('parses Waypoint_XX, Seat_XX, VrBtn_Stand, poster, and model targets', () => {
      expect(parseVrGazeTarget('Waypoint_03')).toEqual({
        type: 'waypoint',
        id: 'Waypoint_03',
      });
      expect(parseVrGazeTarget('Seat_01')).toEqual({
        type: 'seat',
        id: 'Seat_01',
      });
      expect(parseVrGazeTarget('VrBtn_Stand')).toEqual({ type: 'stand' });
      expect(parseVrGazeTarget('Slot_Poster:booth-1')).toEqual({
        type: 'poster',
        boothId: 'booth-1',
      });
      expect(parseVrGazeTarget('Slot_Model:booth-1')).toEqual({
        type: 'model',
        boothId: 'booth-1',
      });
    });

    it('parses RPM controls, Quick Chat presets, close panel, and unknown targets', () => {
      expect(parseVrGazeTarget('VrBtn_RpmPlus')).toEqual({
        type: 'rpm_delta',
        delta: 15,
      });
      expect(parseVrGazeTarget('VrBtn_RpmMinus')).toEqual({
        type: 'rpm_delta',
        delta: -15,
      });
      expect(parseVrGazeTarget('VrBtn_RpmToggle')).toEqual({
        type: 'rpm_toggle',
      });
      expect(parseVrGazeTarget('VrBtn_QuickChat_0')).toEqual({
        type: 'quick_chat',
        message: VR_QUICK_CHAT_PRESETS[0],
      });
      expect(parseVrGazeTarget('VrBtn_QuickChat_3')).toEqual({
        type: 'quick_chat',
        message: VR_QUICK_CHAT_PRESETS[3],
      });
      expect(parseVrGazeTarget('VrBtn_QuickChat_99')).toBeNull();
      expect(parseVrGazeTarget('VrBtn_ClosePanel')).toEqual({
        type: 'close_panel',
      });
      expect(parseVrGazeTarget('Nav_Floor')).toBeNull();
      expect(parseVrGazeTarget('')).toBeNull();
    });
  });

  describe('ExhibitionExperience mode isolation (Review Focus #5)', () => {
    it('shows InspectDevicesScreen in select mode before mounting 3D scene', () => {
      render(
        React.createElement(ExhibitionExperience, {
          initialBooths: [SAMPLE_BOOTH],
        })
      );

      expect(screen.getByLabelText(/Inspect Devices/i)).toBeInTheDocument();
      expect(screen.queryByTestId('scene-loader')).not.toBeInTheDocument();
      expect(screen.queryByTestId('chat-hud-2d')).not.toBeInTheDocument();
    });

    it('shows 2D HUD and modals in Non-VR mode while keeping VR stereo and gaze inactive', () => {
      useVrStore.getState().enterNonVr('Pengunjung');

      render(
        React.createElement(ExhibitionExperience, {
          initialBooths: [SAMPLE_BOOTH],
        })
      );

      expect(screen.getByTestId('scene-loader')).toBeInTheDocument();
      expect(screen.getByTestId('chat-hud-2d')).toBeInTheDocument();
      expect(screen.getByTestId('poster-inspect-modal')).toBeInTheDocument();
      expect(screen.getByTestId('inspect-3d-modal')).toBeInTheDocument();

      expect(nonVrControlsSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ enabled: true })
      );
      expect(vrStereoSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ active: false })
      );
      expect(gazeReticleSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ active: false })
      );
    });

    it('hides all 2D DOM modals/HUD in VR mode and activates VrStereoRenderer, GazeReticle, and VrWorldPanels', () => {
      useMultiplayerStore.getState().setLocalPlayer({
        id: 'vr-player-1',
        nickname: 'VR Guest',
        avatarPreset: 'cyan',
      });
      useVrStore.getState().enterVr('VR Guest');

      render(
        React.createElement(ExhibitionExperience, {
          initialBooths: [SAMPLE_BOOTH],
        })
      );

      // Zero 2D DOM overlays may leak into StereoEffect VR mode
      expect(
        screen.queryByTestId('poster-inspect-modal')
      ).not.toBeInTheDocument();
      expect(screen.queryByTestId('inspect-3d-modal')).not.toBeInTheDocument();
      expect(screen.queryByTestId('chat-hud-2d')).not.toBeInTheDocument();

      // VR 3D stack is active, Non-VR controls disabled
      expect(screen.getByTestId('vr-stereo-renderer')).toHaveAttribute(
        'data-active',
        'true'
      );
      expect(screen.getByTestId('gaze-reticle')).toHaveAttribute(
        'data-active',
        'true'
      );
      expect(screen.getByTestId('vr-world-panels')).toBeInTheDocument();
      expect(nonVrControlsSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ enabled: false })
      );
      // SofaInteraction has no DOM listeners and no enabled prop any more (plan-02
      // Task 9): picks only fire through NonVrControls, which is disabled here.
      expect(sofaInteractionSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          seatPort: expect.any(Object),
          onCameraTransition: expect.any(Function),
        })
      );

      // Verify GazeReticle trigger routes VR actions (Waypoint teleport, RPM +, Quick Chat)
      const gazeProps = gazeReticleSpy.mock.calls.at(-1)?.[0] as {
        onTriggerTarget: (targetId: string, object: THREE.Object3D) => void;
      };
      expect(typeof gazeProps.onTriggerTarget).toBe('function');

      // Waypoint gaze -> schedules VR teleport
      const wpObj = new THREE.Object3D();
      wpObj.name = 'Waypoint_01';
      wpObj.position.set(0, 0.02, -3);
      wpObj.updateMatrixWorld(true);
      gazeProps.onTriggerTarget('Waypoint_01', wpObj);
      expect(useVrStore.getState().pendingTeleport?.position).toEqual([
        0, 1.6, -3,
      ]);

      // Model gaze -> opens VR inspect with booth default_rpm (30) -> RPM +15 -> 45
      gazeProps.onTriggerTarget('Slot_Model:booth-1', new THREE.Object3D());
      expect(useVrStore.getState().vrInspectBoothId).toBe('booth-1');
      expect(useVrStore.getState().vrInspectRpm).toBe(30);

      gazeProps.onTriggerTarget('VrBtn_RpmPlus', new THREE.Object3D());
      expect(useVrStore.getState().vrInspectRpm).toBe(45);

      // Quick Chat preset -> sends chat into multiplayerStore
      gazeProps.onTriggerTarget('VrBtn_QuickChat_0', new THREE.Object3D());
      expect(useMultiplayerStore.getState().chatLog.at(-1)?.text).toBe(
        'Halo semua!'
      );
    });
  });
});

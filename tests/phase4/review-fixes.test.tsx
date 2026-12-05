import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SeatNodeId } from '@/lib/three/layoutCContract';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import * as THREE from 'three';

type FrameCb = (
  state: {
    gl: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    size: { width: number; height: number };
  },
  delta: number
) => void;

const registeredFrames: Array<{ cb: FrameCb; priority: number }> = [];
const stereoRenderMock = vi.fn();
const stereoSetSizeMock = vi.fn();
const stereoSetEyeSeparationMock = vi.fn();

const mockGl = {
  setScissorTest: vi.fn(),
  setViewport: vi.fn(),
  setSize: vi.fn(),
  getSize: vi.fn((target: THREE.Vector2) => target.set(800, 400)),
  domElement: document.createElement('canvas'),
} as unknown as THREE.WebGLRenderer;

const mockScene = new THREE.Scene();
const mockCamera = new THREE.PerspectiveCamera(70, 2, 0.1, 250);
const mockSize = { width: 800, height: 400 };

vi.mock('three/examples/jsm/effects/StereoEffect.js', () => ({
  StereoEffect: function MockStereoEffect() {
    return {
      render: (...args: unknown[]) => stereoRenderMock(...args),
      setSize: (...args: unknown[]) => stereoSetSizeMock(...args),
      setEyeSeparation: (...args: unknown[]) =>
        stereoSetEyeSeparationMock(...args),
    };
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock('@/components/three/LayoutCArchitecture', () => ({
  LayoutCArchitecture: () =>
    React.createElement('div', { 'data-testid': 'layout-c-architecture' }),
}));

vi.mock('@react-three/fiber', () => ({
  useThree: () => ({
    gl: mockGl,
    scene: mockScene,
    camera: mockCamera,
    size: mockSize,
  }),
  useFrame: (cb: FrameCb, priority = 0) => {
    React.useEffect(() => {
      const entry = { cb, priority };
      registeredFrames.push(entry);
      return () => {
        const idx = registeredFrames.indexOf(entry);
        if (idx >= 0) {
          registeredFrames.splice(idx, 1);
        }
      };
    }, [cb, priority]);
  },
}));

vi.mock('@react-three/drei', () => ({
  Text: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('div', { 'data-testid': 'drei-text' }, children),
  useGLTF: Object.assign(
    () => ({ scene: new THREE.Group(), animations: [] }),
    { clear: vi.fn(), preload: vi.fn() }
  ),
}));

const nonVrControlsPropsSpy = vi.fn();
// Captures SofaInteraction's onCameraTransition (plan-02 Task 9): the seat flow
// hands the camera a transition, and the presence is set by the seat port.
const sofaInteractionOnSitSpy = {
  current: null as
    | ((req: {
        position: [number, number, number];
        yaw?: number;
        durationS: number;
      }) => void)
    | null,
};

vi.mock('@/components/three/SceneLoader', () => ({
  SceneLoader: ({ children }: { children?: React.ReactNode }) =>
    React.createElement('div', { 'data-testid': 'scene-loader' }, children),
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
    nonVrControlsPropsSpy(props);
    return React.createElement('div', { 'data-testid': 'non-vr-controls' });
  },
}));

vi.mock('@/components/three/SofaInteraction', () => ({
  SofaInteraction: (props: {
    onCameraTransition: (req: {
      position: [number, number, number];
      yaw?: number;
      durationS: number;
    }) => void;
  }) => {
    sofaInteractionOnSitSpy.current = props.onCameraTransition;
    return React.createElement('div', { 'data-testid': 'sofa-interaction' });
  },
}));

vi.mock('@/components/exhibition/PosterInspectModal', () => ({
  PosterInspectModal: () => null,
}));

vi.mock('@/components/exhibition/Inspect3DModal', () => ({
  Inspect3DModal: () => null,
}));

vi.mock('@/components/exhibition/ChatHud2D', () => ({
  ChatHud2D: () => null,
}));

vi.mock('@/lib/multiplayer/realtimeClient', () => ({
  ExhibitionRealtimeClient: class MockRealtimeClient {
    connect = vi.fn();
    disconnect = vi.fn();
    broadcastPose = vi.fn();
    updatePresenceState = vi.fn((state: 'idle' | 'walking' | 'sitting', seatId: SeatNodeId | null) => {
      useMultiplayerStore.getState().setLocalState(state, seatId);
    });
    sendChat = vi.fn(() => true);
  },
}));

import * as sensors from '@/lib/vr/sensors';
import { resolveGazeTargetFromIntersections } from '@/lib/vr/gazeEngine';
import { GreyboxArchitecture } from '@/components/three/GreyboxArchitecture';
import { VrStereoRenderer } from '@/components/three/VrStereoRenderer';
import { VrWorldPanels } from '@/components/three/VrWorldPanels';
import { ExhibitionExperience } from '@/components/exhibition/ExhibitionExperience';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { useVrStore } from '@/stores/vrStore';
import type { BoothWithCategory } from '@/types/database';

const SAMPLE_BOOTH: BoothWithCategory = {
  id: 'booth-1',
  owner_id: 'owner-1',
  title: 'Zoetrope',
  description: 'Silinder animasi optik.',
  category_id: 'cat-2',
  category: { id: 'cat-2', slug: 'zoetrope', name: 'Zoetrope' },
  model_url: 'https://example.com/zoetrope.glb',
  poster_url: 'https://example.com/zoetrope.webp',
  interaction_type: 'axis_spin',
  spin_axis: 'y',
  default_rpm: 30,
  max_rpm: 120,
  status: 'published',
  slot_index: 0,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

describe('Phase 4 Code Review Regression Fixes (RED -> GREEN)', () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      getExtension: vi.fn().mockReturnValue({ loseContext: vi.fn() }),
    } as never);
    registeredFrames.length = 0;
    stereoRenderMock.mockClear();
    stereoSetSizeMock.mockClear();
    nonVrControlsPropsSpy.mockClear();
    sofaInteractionOnSitSpy.current = null;
    mockCamera.position.set(0, 1.6, 4);
    mockCamera.quaternion.identity();
    useVrStore.getState().reset();
    useMultiplayerStore.getState().reset();
    useExhibitionStore.getState().setBooths([SAMPLE_BOOTH]);
    useExhibitionStore.getState().closeInspection();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    consoleErrorSpy.mockRestore();
    vi.restoreAllMocks();
  });

  it('Fix #1 (Critical): VrPosterPanel3D remounts MeshBasicMaterial via key when poster texture loads so shader compiles USE_MAP', () => {
    let triggerTextureLoad: ((tex: THREE.Texture) => void) | null = null;
    vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(
      (_url, onLoad) => {
        triggerTextureLoad = onLoad ?? null;
        return new THREE.Texture();
      }
    );

    useVrStore.getState().enterVr('VR User');
    useVrStore.getState().openVrPoster('booth-1');

    const { container } = render(
      React.createElement(VrWorldPanels, {
        onSendQuickChat: vi.fn(),
        onStandUp: vi.fn(),
      })
    );

    const posterPanel = container.querySelector('[name="Vr_Poster_Panel"]');
    expect(posterPanel).not.toBeNull();
    // Second mesh inside Vr_Poster_Panel is the poster plane (first is opaque backing box)
    const posterMesh = posterPanel!.querySelectorAll('mesh')[1];
    expect(posterMesh).toBeTruthy();

    const materialBefore = posterMesh.querySelector('meshbasicmaterial');
    expect(materialBefore).not.toBeNull();

    const loadedTex = new THREE.Texture();
    act(() => {
      triggerTextureLoad?.(loadedTex);
    });

    const materialAfter = posterMesh.querySelector('meshbasicmaterial');
    expect(materialAfter).not.toBeNull();
    // Distinct React key MUST unmount placeholder material and mount a new material instance
    expect(materialAfter).not.toBe(materialBefore);
  });

  it('Fix #2 (Critical): VrLowerDock3D keeps yaw frozen when aiming at Row 0 Quick Chat presets (pitch -0.13 rad)', () => {
    useVrStore.getState().enterVr('VR User');
    useVrStore.getState().setVrQuickChatOpen(true);

    const { container } = render(
      React.createElement(VrWorldPanels, {
        onSendQuickChat: vi.fn(),
        onStandUp: vi.fn(),
      })
    );

    const dockEl = container.querySelector('[name="Vr_Lower_Dock"]') as unknown as {
      position?: THREE.Vector3;
      rotation?: THREE.Euler;
    };
    expect(dockEl).not.toBeNull();
    dockEl.position = new THREE.Vector3();
    dockEl.rotation = new THREE.Euler(0, 0, 0, 'YXZ');

    expect(registeredFrames.length).toBeGreaterThan(0);
    const dockFrame = registeredFrames[0].cb;

    // Frame 1: Look slightly above horizon at yaw = 0 -> anchors dock at yaw = 0
    mockCamera.quaternion.setFromEuler(new THREE.Euler(0.1, 0, 0, 'YXZ'));
    dockFrame(
      { gl: mockGl, scene: mockScene, camera: mockCamera, size: mockSize },
      0.016
    );
    expect(dockEl.rotation.y).toBeCloseTo(0, 5);

    // Frame 2: Aim at Row 0 Quick Chat button ("Halo semua!" at pitch -0.13 rad, turning yaw to +0.25 rad)
    mockCamera.quaternion.setFromEuler(new THREE.Euler(-0.13, 0.25, 0, 'YXZ'));
    dockFrame(
      { gl: mockGl, scene: mockScene, camera: mockCamera, size: mockSize },
      0.016
    );
    // Dock MUST remain frozen at yaw = 0 instead of swinging away to 0.25!
    expect(dockEl.rotation.y).toBeCloseTo(0, 5);
  });

  it('Fix #3 (Critical): VrWorldPanels hides VrLowerDock3D (and seated VrBtn_Stand) whenever Poster or RPM panel is open', () => {
    useMultiplayerStore.getState().setLocalPlayer({
      id: 'vr-1',
      nickname: 'Seated VR',
      avatarPreset: 'cyan',
      state: 'sitting',
      seatId: 'Seat_Lounge_01',
    });
    useVrStore.getState().enterVr('Seated VR');
    useVrStore.getState().openVrInspect('booth-1', 30, 120);

    const { container } = render(
      React.createElement(VrWorldPanels, {
        onSendQuickChat: vi.fn(),
        onStandUp: vi.fn(),
      })
    );

    // RPM panel Close button MUST be rendered, while Lower Dock / Berdiri MUST be hidden
    expect(
      container.querySelector('[name="VrBtn_ClosePanel"]')
    ).not.toBeNull();
    expect(container.querySelector('[name="Vr_Lower_Dock"]')).toBeNull();
    expect(container.querySelector('[name="VrBtn_Stand"]')).toBeNull();

    // Closing the RPM panel restores the Lower Dock with seated Berdiri button
    act(() => {
      useVrStore.getState().closeVrPanels();
    });
    expect(container.querySelector('[name="Vr_Lower_Dock"]')).not.toBeNull();
    expect(container.querySelector('[name="VrBtn_Stand"]')).not.toBeNull();
  });

  it('Fix #4 (Important): GreyboxArchitecture Waypoint_XX includes a filled circleGeometry hit disc so center-aimed gaze hits', () => {
    const { container } = render(
      React.createElement(GreyboxArchitecture, {
        segmentCount: 1,
        approvedCount: 1,
      })
    );

    const wp1 = container.querySelector('[name="Waypoint_01"]');
    expect(wp1).not.toBeNull();
    expect(wp1!.querySelector('ringgeometry')).not.toBeNull();
    expect(wp1!.querySelector('circlegeometry')).not.toBeNull();
  });

  it('Fix #5 (Important): Exiting to InspectDevicesScreen and re-entering resets stale forcedCameraTarget, sitting state, and preserves guest nickname', () => {
    useMultiplayerStore.getState().setLocalPlayer({
      id: 'p-1',
      nickname: 'Budi',
      avatarPreset: 'cyan',
      state: 'idle',
      seatId: null,
    });
    useVrStore.getState().enterNonVr('Budi');

    render(
      React.createElement(ExhibitionExperience, {
        initialBooths: [SAMPLE_BOOTH],
      })
    );

    // Simulate sitting on Seat_Lounge_01 in Non-VR: the seat port publishes 'sitting'
    // when the seat is granted, then the camera transition is handed over.
    act(() => {
      useMultiplayerStore.getState().setLocalState('sitting', 'Seat_Lounge_01');
      sofaInteractionOnSitSpy.current?.({
        position: [0, 1.18, -6],
        yaw: 0,
        durationS: 0.35,
      });
    });
    expect(useMultiplayerStore.getState().localPlayer?.state).toBe('sitting');

    // Return to Inspect Devices ("Ganti Mode / VR")
    act(() => {
      useVrStore.getState().exitToSelect();
    });

    // Guest nickname 'Budi' should be preserved in the input, and sitting state reset to 'idle'
    expect(useMultiplayerStore.getState().localPlayer?.state).toBe('idle');
    expect(useMultiplayerStore.getState().localPlayer?.seatId).toBeNull();
    const nicknameInput = screen.getByLabelText(
      /Nama Tampilan/i
    ) as HTMLInputElement;
    expect(nicknameInput.value).toBe('Budi');

    // Re-enter Non-VR -> NonVrControls must NOT receive stale forcedTarget from previous seat
    fireEvent.click(screen.getByRole('button', { name: /Mode Non-VR/i }));
    expect(nonVrControlsPropsSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ forcedTarget: null })
    );
  });

  it('Fix #6 (Important): VrStereoRenderer updates gyro camera pose at priority < 0 before priority 0 reticle/dock and renders StereoEffect at priority 1', () => {
    vi.spyOn(sensors, 'acquireScreenWakeLock').mockResolvedValue(null);
    vi.spyOn(sensors, 'exitAppFullscreen').mockResolvedValue(undefined);
    const updateMatrixSpy = vi.spyOn(mockCamera, 'updateMatrixWorld');

    render(React.createElement(VrStereoRenderer, { active: true }));

    const posePass = registeredFrames.find((f) => f.priority < 0);
    const renderPass = registeredFrames.find((f) => f.priority === 1);
    expect(posePass).toBeDefined();
    expect(renderPass).toBeDefined();

    // Dispatch a real deviceorientation event
    const event = new Event('deviceorientation') as DeviceOrientationEvent;
    Object.defineProperty(event, 'alpha', { value: 90 });
    Object.defineProperty(event, 'beta', { value: 90 });
    Object.defineProperty(event, 'gamma', { value: 0 });
    window.dispatchEvent(event);

    // Run priority -1 pose pass (BEFORE priority 0 reticle/dock)
    posePass!.cb(
      { gl: mockGl, scene: mockScene, camera: mockCamera, size: mockSize },
      0.016
    );
    expect(stereoRenderMock).not.toHaveBeenCalled();
    expect(updateMatrixSpy).toHaveBeenCalled();
    // Quaternion should have rotated away from identity due to alpha=90
    expect(mockCamera.quaternion.equals(new THREE.Quaternion())).toBe(false);

    // Run priority 1 stereo render pass (AFTER priority 0 reticle/dock)
    renderPass!.cb(
      { gl: mockGl, scene: mockScene, camera: mockCamera, size: mockSize },
      0.016
    );
    expect(stereoRenderMock).toHaveBeenCalledWith(mockScene, mockCamera);
  });

  it('Fix #7 (Important): GazeReticle ignores d = 2 Booth_Placeholder meshes so distant GLBs are not fetched early', () => {
    const boothGroup = new THREE.Group();
    boothGroup.name = 'Booth_Slot_8';
    boothGroup.userData = { boothId: 'booth-far', segmentIndex: 2 };

    const placeholderGroup = new THREE.Group();
    placeholderGroup.name = 'Booth_Placeholder';
    boothGroup.add(placeholderGroup);

    const placeholderModel = new THREE.Mesh();
    placeholderModel.name = 'Slot_Model_01';
    placeholderGroup.add(placeholderModel);

    const placeholderPoster = new THREE.Mesh();
    placeholderPoster.name = 'Slot_Poster_01';
    placeholderGroup.add(placeholderPoster);

    expect(
      resolveGazeTargetFromIntersections([
        { object: placeholderModel, distance: 18 },
      ])
    ).toBeNull();

    expect(
      resolveGazeTargetFromIntersections([
        { object: placeholderPoster, distance: 18 },
      ])
    ).toBeNull();
  });

  it('Fix #8 (Important): VrStereoRenderer exits on Escape and falls back to Non-VR when deviceorientation emits null or times out without data', () => {
    vi.useFakeTimers();
    vi.spyOn(sensors, 'acquireScreenWakeLock').mockResolvedValue(null);
    vi.spyOn(sensors, 'exitAppFullscreen').mockResolvedValue(undefined);

    // Case A: Escape key exits VR to select screen
    useVrStore.getState().enterVr('Desktop User');
    const first = render(
      React.createElement(VrStereoRenderer, { active: true })
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useVrStore.getState().mode).toBe('select');
    first.unmount();

    // Case B: Chrome Desktop / blocked Android emits all-null deviceorientation -> immediate fallback
    useVrStore.getState().enterVr('Blocked Sensor User');
    const second = render(
      React.createElement(VrStereoRenderer, { active: true })
    );
    const nullEvent = new Event('deviceorientation') as DeviceOrientationEvent;
    Object.defineProperty(nullEvent, 'alpha', { value: null });
    Object.defineProperty(nullEvent, 'beta', { value: null });
    Object.defineProperty(nullEvent, 'gamma', { value: null });
    window.dispatchEvent(nullEvent);

    expect(useVrStore.getState().mode).toBe('non-vr');
    expect(useVrStore.getState().fallbackNotice).toMatch(/gyroscope/i);
    second.unmount();

    // Case C: No deviceorientation events arrive within timeout -> automatic fallback
    useVrStore.getState().enterVr('Silent Desktop User');
    const third = render(
      React.createElement(VrStereoRenderer, { active: true })
    );
    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(useVrStore.getState().mode).toBe('non-vr');
    expect(useVrStore.getState().fallbackNotice).toMatch(/gyroscope/i);
    third.unmount();

    // Case D: Valid sensor reading cancels watchdog so real phones stay in VR
    useVrStore.getState().enterVr('Real Phone VR');
    const fourth = render(
      React.createElement(VrStereoRenderer, { active: true })
    );
    const validEvent = new Event('deviceorientation') as DeviceOrientationEvent;
    Object.defineProperty(validEvent, 'alpha', { value: 10 });
    Object.defineProperty(validEvent, 'beta', { value: 85 });
    Object.defineProperty(validEvent, 'gamma', { value: 2 });
    window.dispatchEvent(validEvent);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(useVrStore.getState().mode).toBe('vr');
    fourth.unmount();
  });
});

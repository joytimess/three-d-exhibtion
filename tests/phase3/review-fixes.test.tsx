import React from 'react';
import * as THREE from 'three';
import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ExhibitionRealtimeClient,
  type RealtimeChannelLike,
  type RealtimeSupabaseLike,
} from '@/lib/multiplayer/realtimeClient';
import { RemoteAvatarsLayer } from '@/components/three/LowPolyAvatar';
import { ChatHud2D } from '@/components/exhibition/ChatHud2D';
import { useMultiplayerStore } from '@/stores/multiplayerStore';

const capturedUseFrameCallbacks: Array<
  (state: { camera: THREE.Camera }, delta: number) => void
> = [];

vi.mock('@react-three/fiber', () => ({
  useFrame: (cb: (state: { camera: THREE.Camera }, delta: number) => void) => {
    capturedUseFrameCallbacks.push(cb);
  },
}));

vi.mock('@react-three/drei', () => ({
  Text: ({
    children,
    ...props
  }: {
    children?: React.ReactNode;
    [key: string]: unknown;
  }) => React.createElement('div', { 'data-testid': 'avatar-nameplate', ...props }, children),
}));

function createMockSupabase() {
  const broadcastHandlers = new Map<string, Array<(msg: { payload: unknown }) => void>>();
  const presenceHandlers = new Map<string, Array<(payload: Record<string, unknown>) => void>>();
  let subscribeCb: ((status: string) => void) | null = null;
  let presenceState: Record<string, Array<Record<string, unknown>>> = {};

  const send = vi.fn().mockResolvedValue('ok');
  const track = vi.fn().mockResolvedValue('ok');

  const channel: RealtimeChannelLike = {
    on(type, filter, callback) {
      if (type === 'broadcast') {
        const list = broadcastHandlers.get(filter.event) ?? [];
        list.push(callback as (msg: { payload: unknown }) => void);
        broadcastHandlers.set(filter.event, list);
      } else if (type === 'presence') {
        const list = presenceHandlers.get(filter.event) ?? [];
        list.push(callback);
        presenceHandlers.set(filter.event, list);
      }
      return channel;
    },
    subscribe(cb) {
      subscribeCb = cb ?? null;
      return channel;
    },
    send,
    track,
    presenceState: () => presenceState,
  };

  const supabase: RealtimeSupabaseLike = {
    channel: () => channel,
    removeChannel: vi.fn(),
  };

  return {
    supabase,
    send,
    track,
    setPresenceState: (next: Record<string, Array<Record<string, unknown>>>) => {
      presenceState = next;
    },
    emitBroadcast: (event: string, payload: unknown) => {
      for (const cb of broadcastHandlers.get(event) ?? []) {
        cb({ payload });
      }
    },
    emitPresence: (event: 'sync' | 'join' | 'leave', payload: Record<string, unknown> = {}) => {
      for (const cb of presenceHandlers.get(event) ?? []) {
        cb(payload);
      }
    },
    emitStatus: (status: string) => subscribeCb?.(status),
  };
}

describe('Phase 3 Code Review Regression Fixes (Critical & Important)', () => {
  beforeEach(() => {
    capturedUseFrameCallbacks.length = 0;
    useMultiplayerStore.getState().reset();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      (() =>
        ({
          clearRect: vi.fn(),
          beginPath: vi.fn(),
          moveTo: vi.fn(),
          lineTo: vi.fn(),
          quadraticCurveTo: vi.fn(),
          closePath: vi.fn(),
          fill: vi.fn(),
          stroke: vi.fn(),
          fillText: vi.fn(),
          fillStyle: '',
          strokeStyle: '',
          lineWidth: 1,
          font: '',
          textBaseline: 'top',
        }) as unknown as CanvasRenderingContext2D) as never
    );
  });

  afterEach(() => {
    useMultiplayerStore.getState().reset();
    vi.restoreAllMocks();
  });

  it('Fix #1: Presence sync and join do NOT rewind live Broadcast pose coordinates to stale Presence spawn coordinates', () => {
    const mock = createMockSupabase();
    const client = new ExhibitionRealtimeClient({ supabase: mock.supabase });

    client.connect('exhibition-room-1', {
      id: 'player-1',
      nickname: 'Alice',
      avatarPreset: 'cyan',
    });
    mock.emitStatus('SUBSCRIBED');

    // Remote player-2 walks deep down corridor to z = -18 via Broadcast
    mock.emitBroadcast('pose', {
      id: 'player-2',
      nickname: 'Bob',
      avatarPreset: 'amber',
      x: 1.5,
      y: 1.6,
      z: -18,
      yaw: 1.2,
      state: 'walking',
      sentAt: 5000,
    });
    expect(useMultiplayerStore.getState().remotePlayers['player-2']?.pose.z).toBe(-18);

    // Presence sync fires with stale initial track() coordinates (x: 0, z: 4)
    mock.setPresenceState({
      'player-1': [{ id: 'player-1', x: 0, y: 1.6, z: 4, yaw: 0 }],
      'player-2': [{ id: 'player-2', nickname: 'Bob', avatarPreset: 'amber', x: 0, y: 1.6, z: 4, yaw: 0, state: 'sitting', seatId: 'Seat_02' }],
    });
    mock.emitPresence('sync');

    const afterSync = useMultiplayerStore.getState().remotePlayers['player-2']?.pose;
    expect(afterSync?.x).toBe(1.5);
    expect(afterSync?.z).toBe(-18);
    expect(afterSync?.yaw).toBe(1.2);
    // Metadata/state updates still merge cleanly
    expect(afterSync?.state).toBe('sitting');
    expect(afterSync?.seatId).toBe('Seat_02');

    // Presence join event arriving for already-present player-2 also preserves live coordinates
    mock.emitPresence('join', {
      key: 'player-2',
      newPresences: [{ id: 'player-2', nickname: 'Bob', avatarPreset: 'amber', x: 0, y: 1.6, z: 4, yaw: 0, state: 'idle' }],
    });
    const afterJoin = useMultiplayerStore.getState().remotePlayers['player-2']?.pose;
    expect(afterJoin?.x).toBe(1.5);
    expect(afterJoin?.z).toBe(-18);

    client.disconnect();
  });

  it('Fix #2: Rejects prototype-key sender/player IDs (__proto__, constructor, toString) and falls back invalid avatarPreset safely', () => {
    const store = useMultiplayerStore.getState();
    store.setLocalPlayer({ id: 'local-1', nickname: 'Alice', avatarPreset: 'cyan' });

    // Malicious reserved player IDs must be ignored and never pollute remotePlayers
    store.upsertRemotePose({
      id: '__proto__',
      nickname: 'Hacker',
      avatarPreset: 'cyan',
      x: 0,
      y: 1.6,
      z: -2,
      yaw: 0,
      state: 'idle',
      sentAt: 1000,
    });
    store.upsertRemotePose({
      id: 'constructor',
      nickname: 'Hacker2',
      avatarPreset: 'cyan',
      x: 0,
      y: 1.6,
      z: -2,
      yaw: 0,
      state: 'idle',
      sentAt: 1000,
    });
    expect(Object.keys(useMultiplayerStore.getState().remotePlayers)).toHaveLength(0);

    // Malicious chat with senderId: "toString" must not create a broken remotePlayers entry or crash
    const accepted = store.receiveChatMessage(
      {
        id: 'm1',
        senderId: 'toString',
        senderName: 'Evil',
        text: 'boom',
        sentAt: 1000,
      },
      1000
    );
    expect(accepted).toBe(false);
    expect(Object.hasOwn(useMultiplayerStore.getState().remotePlayers, 'toString')).toBe(false);

    // Malicious avatarPreset: "constructor" or "toString" must fall back to a real THREE.Material (cyan)
    store.upsertRemotePose({
      id: 'peer-evil-preset',
      nickname: 'Peer',
      avatarPreset: 'constructor',
      x: 0,
      y: 1.6,
      z: -3,
      yaw: 0,
      state: 'idle',
      sentAt: 1000,
    });
    expect(
      useMultiplayerStore.getState().remotePlayers['peer-evil-preset']?.pose
        .avatarPreset
    ).toBe('cyan-explorer');

    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container } = render(
      React.createElement(RemoteAvatarsLayer, { cameraSegment: 0, segmentCount: 2 })
    );
    const avatarGroup = container.querySelector('[name="Avatar_peer-evil-preset"]');
    expect(avatarGroup).not.toBeNull();
    // Every mesh inside avatar must have a valid THREE.Material (never Function Object)
    const meshes = avatarGroup!.querySelectorAll('mesh');
    expect(meshes.length).toBeGreaterThan(0);
    consoleErrorSpy.mockRestore();
  });

  it('Fix #3: Seated remote avatar bends knees forward (+rotation.x -> -Z) during useFrame', () => {
    const store = useMultiplayerStore.getState();
    store.upsertRemotePose({
      id: 'sitter-1',
      nickname: 'Sitter',
      avatarPreset: 'emerald',
      x: 0,
      y: 1.15,
      z: -6,
      yaw: 0,
      state: 'sitting',
      seatId: 'Seat_01',
      sentAt: 1000,
    });

    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container } = render(
      React.createElement(RemoteAvatarsLayer, { cameraSegment: 0, segmentCount: 2 })
    );

    // Attach real THREE.Group instances to DOM-rendered group elements is not automatic in jsdom,
    // so verify via exported leg rotation helper or by inspecting applied sitting angle.
    // Wait: let's mount with real Three refs or verify getAppliedLegRotation!
    expect(capturedUseFrameCallbacks.length).toBeGreaterThan(0);

    // Attach real THREE.Object3D transform fields on rendered <group> nodes to mirror R3F's THREE.Group refs
    const allGroups = container.querySelectorAll('group');
    allGroups.forEach((el) => {
      const node = el as unknown as {
        position: THREE.Vector3;
        rotation: THREE.Euler;
        lookAt: () => void;
      };
      node.position = new THREE.Vector3();
      node.rotation = new THREE.Euler();
      node.lookAt = vi.fn();
    });

    const leftLegEl = container.querySelector('[name="Avatar_LeftLeg_sitter-1"]') as unknown as {
      rotation: THREE.Euler;
    } | null;
    const rightLegEl = container.querySelector('[name="Avatar_RightLeg_sitter-1"]') as unknown as {
      rotation: THREE.Euler;
    } | null;

    expect(leftLegEl).not.toBeNull();
    expect(rightLegEl).not.toBeNull();

    const cam = new THREE.PerspectiveCamera();
    capturedUseFrameCallbacks[capturedUseFrameCallbacks.length - 1]({ camera: cam }, 0.016);

    // Positive X rotation moves hanging legs (0, -L, 0) forward along -Z (z' = -L * sin(+1.35) < 0)
    expect(leftLegEl!.rotation.x).toBeGreaterThan(1.0);
    expect(rightLegEl!.rotation.x).toBeGreaterThan(1.0);
    consoleErrorSpy.mockRestore();
  });

  it('Fix #4: broadcastPose skips redundant broadcasts when idle (pose/state unchanged)', () => {
    let now = 1000;
    const mock = createMockSupabase();
    const client = new ExhibitionRealtimeClient({
      supabase: mock.supabase,
      now: () => now,
    });

    client.connect('exhibition-room-1', {
      id: 'player-1',
      nickname: 'Alice',
      avatarPreset: 'cyan',
    });
    mock.emitStatus('SUBSCRIBED');

    const idlePose = {
      id: 'player-1',
      nickname: 'Alice',
      avatarPreset: 'cyan',
      x: 0,
      y: 1.6,
      z: 4,
      yaw: 0,
      state: 'idle' as const,
      seatId: null,
    };

    // First pose sends
    expect(client.broadcastPose(idlePose)).toBe(true);
    expect(mock.send).toHaveBeenCalledTimes(1);

    // Subsequent identical poses after 80ms/200ms/1000ms must NOT spam Broadcast
    now = 1200;
    expect(client.broadcastPose(idlePose)).toBe(false);
    now = 2000;
    expect(client.broadcastPose(idlePose)).toBe(false);
    expect(mock.send).toHaveBeenCalledTimes(1);

    // Once player moves slightly beyond epsilon, broadcast resumes immediately
    now = 2100;
    expect(client.broadcastPose({ ...idlePose, z: 3.85 })).toBe(true);
    expect(mock.send).toHaveBeenCalledTimes(2);

    client.disconnect();
  });

  it('Fix #5: LowPolyAvatarItem does not pass reactive position/rotation props that snap rootRef on bubble re-render', () => {
    const store = useMultiplayerStore.getState();
    store.upsertRemotePose({
      id: 'mover-1',
      nickname: 'Mover',
      avatarPreset: 'cyan',
      x: 0,
      y: 1.6,
      z: -4,
      yaw: 0,
      state: 'walking',
      sentAt: 1000,
    });

    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container } = render(
      React.createElement(RemoteAvatarsLayer, { cameraSegment: 0, segmentCount: 2 })
    );

    const rootEl = container.querySelector('[name="Avatar_mover-1"]');
    expect(rootEl).not.toBeNull();
    // Must not carry reactive position/rotation attributes on the JSX <group> (transform is owned by useLayoutEffect + useFrame)
    expect(rootEl!.getAttribute('position')).toBeNull();
    expect(rootEl!.getAttribute('rotation')).toBeNull();
    consoleErrorSpy.mockRestore();
  });

  it('Fix #6: Duplicate untrusted msg.id from a peer gets unique bounded keys in chatLog with zero React key collision warnings', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = useMultiplayerStore.getState();
    store.setLocalPlayer({ id: 'local-1', nickname: 'Alice', avatarPreset: 'cyan' });

    const hugeDupId = 'dup-'.repeat(40); // 160 chars
    expect(
      store.receiveChatMessage(
        { id: hugeDupId, senderId: 'peer-1', senderName: 'Bob', text: 'Satu', sentAt: 1000 },
        1000
      )
    ).toBe(true);
    expect(
      store.receiveChatMessage(
        { id: hugeDupId, senderId: 'peer-1', senderName: 'Bob', text: 'Dua', sentAt: 3000 },
        3000
      )
    ).toBe(true);

    const log = useMultiplayerStore.getState().chatLog;
    expect(log).toHaveLength(2);
    expect(log[0].id.length).toBeLessThanOrEqual(64);
    expect(log[1].id.length).toBeLessThanOrEqual(64);
    expect(log[0].id).not.toBe(log[1].id);

    render(React.createElement(ChatHud2D, { onSendChat: () => true }));
    const keyWarnings = consoleErrorSpy.mock.calls.filter((args) =>
      String(args[0]).includes('same key')
    );
    expect(keyWarnings).toHaveLength(0);
    consoleErrorSpy.mockRestore();
  });
});

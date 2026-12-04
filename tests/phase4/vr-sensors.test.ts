import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { detectDeviceCapabilities } from '@/lib/vr/deviceCheck';
import {
  acquireScreenWakeLock,
  applyDeviceOrientationToQuaternion,
  requestAppFullscreen,
  requestGyroscopePermission,
} from '@/lib/vr/sensors';
import { useVrStore } from '@/stores/vrStore';

describe('Phase 4 — VR Device Check, Sensors & vrStore', () => {
  const originalDeviceOrientationEvent = (
    globalThis as Record<string, unknown>
  ).DeviceOrientationEvent;

  beforeEach(() => {
    useVrStore.getState().reset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalDeviceOrientationEvent === undefined) {
      delete (globalThis as Record<string, unknown>).DeviceOrientationEvent;
    } else {
      Object.defineProperty(globalThis, 'DeviceOrientationEvent', {
        value: originalDeviceOrientationEvent,
        configurable: true,
        writable: true,
      });
    }
  });

  describe('requestGyroscopePermission', () => {
    it('returns "granted" when iOS DeviceOrientationEvent.requestPermission resolves "granted"', async () => {
      const requestPermission = vi.fn().mockResolvedValue('granted');
      Object.defineProperty(globalThis, 'DeviceOrientationEvent', {
        value: { requestPermission },
        configurable: true,
        writable: true,
      });

      const result = await requestGyroscopePermission();
      expect(requestPermission).toHaveBeenCalledTimes(1);
      expect(result).toBe('granted');
    });

    it('returns "denied" without throwing when iOS requestPermission resolves "denied"', async () => {
      const requestPermission = vi.fn().mockResolvedValue('denied');
      Object.defineProperty(globalThis, 'DeviceOrientationEvent', {
        value: { requestPermission },
        configurable: true,
        writable: true,
      });

      const result = await requestGyroscopePermission();
      expect(requestPermission).toHaveBeenCalledTimes(1);
      expect(result).toBe('denied');
    });

    it('returns "denied" without uncaught error when iOS requestPermission rejects or throws', async () => {
      const requestPermission = vi
        .fn()
        .mockRejectedValue(new Error('NotAllowedError'));
      Object.defineProperty(globalThis, 'DeviceOrientationEvent', {
        value: { requestPermission },
        configurable: true,
        writable: true,
      });

      const result = await requestGyroscopePermission();
      expect(result).toBe('denied');
    });

    it('returns "granted" when DeviceOrientationEvent exists without iOS requestPermission (Android/standard)', async () => {
      Object.defineProperty(globalThis, 'DeviceOrientationEvent', {
        value: function MockDeviceOrientationEvent() {},
        configurable: true,
        writable: true,
      });

      const result = await requestGyroscopePermission();
      expect(result).toBe('granted');
    });

    it('returns "unsupported" when DeviceOrientationEvent is unavailable', async () => {
      delete (globalThis as Record<string, unknown>).DeviceOrientationEvent;

      const result = await requestGyroscopePermission();
      expect(result).toBe('unsupported');
    });
  });

  describe('applyDeviceOrientationToQuaternion', () => {
    it('returns a normalized quaternion (length ~ 1) for screenOrientationDeg 0, 90, and -90', () => {
      const target = new THREE.Quaternion();

      for (const screenDeg of [0, 90, -90, 270]) {
        const out = applyDeviceOrientationToQuaternion(
          target,
          45,
          60,
          -20,
          screenDeg
        );
        expect(out).toBe(target);
        expect(out.length()).toBeCloseTo(1, 5);
      }
    });

    it('keeps horizon level (camera up = +Y) in portrait (0) and Cardboard landscape (90 / -90 / 270)', () => {
      const q = new THREE.Quaternion();
      const worldUp = new THREE.Vector3();

      // Portrait upright: beta=90, gamma=0, orient=0
      applyDeviceOrientationToQuaternion(q, 0, 90, 0, 0);
      worldUp.set(0, 1, 0).applyQuaternion(q);
      expect(worldUp.x).toBeCloseTo(0, 5);
      expect(worldUp.y).toBeCloseTo(1, 5);
      expect(worldUp.z).toBeCloseTo(0, 5);

      // Landscape-left upright (Cardboard 90deg): beta=0, gamma=-90, orient=90
      applyDeviceOrientationToQuaternion(q, 0, 0, -90, 90);
      worldUp.set(0, 1, 0).applyQuaternion(q);
      expect(worldUp.x).toBeCloseTo(0, 5);
      expect(worldUp.y).toBeCloseTo(1, 5);
      expect(worldUp.z).toBeCloseTo(0, 5);

      // Landscape-right upright (Cardboard -90deg & 270deg): beta=0, gamma=90
      for (const orient of [-90, 270]) {
        applyDeviceOrientationToQuaternion(q, 0, 0, 90, orient);
        worldUp.set(0, 1, 0).applyQuaternion(q);
        expect(worldUp.x).toBeCloseTo(0, 5);
        expect(worldUp.y).toBeCloseTo(1, 5);
        expect(worldUp.z).toBeCloseTo(0, 5);
      }
    });

    it('safely handles NaN or Infinity sensor inputs without producing NaN quaternion', () => {
      const q = new THREE.Quaternion();
      applyDeviceOrientationToQuaternion(q, Number.NaN, Infinity, -Infinity, NaN);
      expect(Number.isFinite(q.x)).toBe(true);
      expect(Number.isFinite(q.y)).toBe(true);
      expect(Number.isFinite(q.z)).toBe(true);
      expect(Number.isFinite(q.w)).toBe(true);
      expect(q.length()).toBeCloseTo(1, 5);
    });
  });

  describe('detectDeviceCapabilities, Wake Lock & Fullscreen helpers', () => {
    it('detects capabilities including iOS requestPermission and WebGL2 probe', () => {
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
        getExtension: vi.fn().mockReturnValue({ loseContext: vi.fn() }),
      } as never);
      Object.defineProperty(globalThis, 'DeviceOrientationEvent', {
        value: { requestPermission: vi.fn() },
        configurable: true,
        writable: true,
      });

      const caps = detectDeviceCapabilities();
      expect(caps.webgl2).toBe(true);
      expect(caps.hasDeviceOrientation).toBe(true);
      expect(caps.requiresIosOrientationPermission).toBe(true);
      expect(typeof caps.supportsFullscreen).toBe('boolean');
      expect(typeof caps.supportsWakeLock).toBe('boolean');
      expect(typeof caps.isHttpsOrLocalhost).toBe('boolean');
    });

    it('acquireScreenWakeLock resolves sentinel when supported and returns null on error/unsupported', async () => {
      const fakeSentinel = {
        released: false,
        release: vi.fn().mockResolvedValue(undefined),
      } as unknown as WakeLockSentinel;
      const requestMock = vi.fn().mockResolvedValue(fakeSentinel);

      Object.defineProperty(navigator, 'wakeLock', {
        value: { request: requestMock },
        configurable: true,
      });

      const sentinel = await acquireScreenWakeLock();
      expect(requestMock).toHaveBeenCalledWith('screen');
      expect(sentinel).toBe(fakeSentinel);

      requestMock.mockRejectedValueOnce(new Error('Battery saver'));
      const failed = await acquireScreenWakeLock();
      expect(failed).toBeNull();
    });

    it('requestAppFullscreen returns true on success and false when rejected or unsupported', async () => {
      const el = document.createElement('div');
      el.requestFullscreen = vi.fn().mockResolvedValue(undefined);

      await expect(requestAppFullscreen(el)).resolves.toBe(true);

      el.requestFullscreen = vi.fn().mockRejectedValue(new Error('Denied'));
      await expect(requestAppFullscreen(el)).resolves.toBe(false);
    });
  });

  describe('useVrStore', () => {
    it('transitions mode to non-vr and sets fallbackNotice on fallbackToNonVr', () => {
      useVrStore.getState().fallbackToNonVr('Izin ditolak');
      const state = useVrStore.getState();

      expect(state.mode).toBe('non-vr');
      expect(state.fallbackNotice).toBe('Izin ditolak');
    });

    it('manages VR mode entry, panels, quick chat, teleport fade, and exit', () => {
      const store = useVrStore.getState();
      store.enterVr('Pengunjung VR');
      expect(useVrStore.getState().mode).toBe('vr');
      expect(useVrStore.getState().nickname).toBe('Pengunjung VR');
      expect(useVrStore.getState().fallbackNotice).toBeNull();

      useVrStore.getState().openVrPoster('booth-1');
      expect(useVrStore.getState().vrPosterBoothId).toBe('booth-1');
      expect(useVrStore.getState().vrInspectBoothId).toBeNull();

      useVrStore.getState().openVrInspect('booth-2');
      expect(useVrStore.getState().vrInspectBoothId).toBe('booth-2');
      expect(useVrStore.getState().vrPosterBoothId).toBeNull();

      useVrStore.getState().toggleVrQuickChat();
      expect(useVrStore.getState().vrQuickChatOpen).toBe(true);

      useVrStore.getState().setTeleportFade(1.5);
      expect(useVrStore.getState().teleportFadeOpacity).toBe(1);
      useVrStore.getState().setTeleportFade(-0.2);
      expect(useVrStore.getState().teleportFadeOpacity).toBe(0);

      useVrStore.getState().closeVrPanels();
      expect(useVrStore.getState().vrPosterBoothId).toBeNull();
      expect(useVrStore.getState().vrInspectBoothId).toBeNull();
      expect(useVrStore.getState().vrQuickChatOpen).toBe(false);

      useVrStore.getState().exitToSelect();
      expect(useVrStore.getState().mode).toBe('select');
    });
  });
});

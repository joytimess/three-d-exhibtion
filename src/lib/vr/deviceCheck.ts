export function isWebGL2Supported(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (gl === null) {
      return false;
    }
    gl.getExtension?.('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export interface DeviceCapabilities {
  webgl2: boolean;
  hasDeviceOrientation: boolean;
  requiresIosOrientationPermission: boolean;
  supportsFullscreen: boolean;
  supportsWakeLock: boolean;
  isHttpsOrLocalhost: boolean;
}

interface DeviceOrientationEventWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

interface WebkitFullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

function getDeviceOrientationCtor(): DeviceOrientationEventWithPermission | null {
  if (typeof globalThis === 'undefined') {
    return null;
  }
  const ctor = (
    globalThis as {
      DeviceOrientationEvent?: DeviceOrientationEventWithPermission;
    }
  ).DeviceOrientationEvent;
  return ctor ?? null;
}

export function detectDeviceCapabilities(): DeviceCapabilities {
  const webgl2 = isWebGL2Supported();
  const orientationCtor = getDeviceOrientationCtor();
  const hasDeviceOrientation = orientationCtor !== null;
  const requiresIosOrientationPermission =
    hasDeviceOrientation &&
    typeof orientationCtor.requestPermission === 'function';

  let supportsFullscreen = false;
  if (typeof document !== 'undefined') {
    const root = document.documentElement as WebkitFullscreenElement | null;
    supportsFullscreen = Boolean(
      document.fullscreenEnabled ||
        typeof root?.requestFullscreen === 'function' ||
        typeof root?.webkitRequestFullscreen === 'function'
    );
  }

  const supportsWakeLock =
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    typeof navigator.wakeLock?.request === 'function';

  let isHttpsOrLocalhost = false;
  if (typeof window !== 'undefined') {
    const protocol = window.location?.protocol ?? '';
    const hostname = window.location?.hostname ?? '';
    isHttpsOrLocalhost =
      window.isSecureContext === true ||
      protocol === 'https:' ||
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '[::1]';
  }

  return {
    webgl2,
    hasDeviceOrientation,
    requiresIosOrientationPermission,
    supportsFullscreen,
    supportsWakeLock,
    isHttpsOrLocalhost,
  };
}

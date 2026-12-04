import * as THREE from 'three';

export type GyroPermissionResult = 'granted' | 'denied' | 'unsupported';

interface DeviceOrientationEventConstructorLike {
  requestPermission?: () => Promise<'granted' | 'denied' | string>;
}

interface WebkitFullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface WebkitFullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

// Module-level scratch objects for zero per-frame heap allocation in 3DoF VR loop
const ZEE = new THREE.Vector3(0, 0, 1);
const Q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // -PI/2 around X
const scratchEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const scratchQ0 = new THREE.Quaternion();

/**
 * Requests gyroscope / DeviceOrientation permission.
 * MUST be invoked directly inside a synchronous user click event handler for iOS Safari.
 */
export async function requestGyroscopePermission(): Promise<GyroPermissionResult> {
  if (typeof globalThis === 'undefined') {
    return 'unsupported';
  }

  const ctor = (
    globalThis as {
      DeviceOrientationEvent?: DeviceOrientationEventConstructorLike;
    }
  ).DeviceOrientationEvent;

  if (!ctor) {
    return 'unsupported';
  }

  if (typeof ctor.requestPermission === 'function') {
    try {
      // Called synchronously before any await to preserve iOS Safari user-gesture activation
      const response = await ctor.requestPermission();
      return response === 'granted' ? 'granted' : 'denied';
    } catch {
      return 'denied';
    }
  }

  return 'granted';
}

/**
 * Converts DeviceOrientationEvent angles (degrees) + screen orientation angle (0 / 90 / -90 / 270)
 * into a normalized Three.js camera Quaternion using the standard DeviceOrientationControls transform.
 * Zero heap allocations per call.
 */
export function applyDeviceOrientationToQuaternion(
  target: THREE.Quaternion,
  alphaDeg: number,
  betaDeg: number,
  gammaDeg: number,
  screenOrientationDeg: number
): THREE.Quaternion {
  const alpha = THREE.MathUtils.degToRad(
    Number.isFinite(alphaDeg) ? alphaDeg : 0
  );
  const beta = THREE.MathUtils.degToRad(Number.isFinite(betaDeg) ? betaDeg : 0);
  const gamma = THREE.MathUtils.degToRad(
    Number.isFinite(gammaDeg) ? gammaDeg : 0
  );
  const orient = THREE.MathUtils.degToRad(
    Number.isFinite(screenOrientationDeg) ? screenOrientationDeg : 0
  );

  scratchEuler.set(beta, alpha, -gamma, 'YXZ');
  target.setFromEuler(scratchEuler);
  target.multiply(Q1);
  target.multiply(scratchQ0.setFromAxisAngle(ZEE, -orient));
  target.normalize();
  return target;
}

export function getScreenOrientationAngle(): number {
  if (typeof window === 'undefined') {
    return 0;
  }
  const screenAngle = window.screen?.orientation?.angle;
  if (typeof screenAngle === 'number' && Number.isFinite(screenAngle)) {
    return screenAngle;
  }
  const legacyAngle = (window as { orientation?: number }).orientation;
  if (typeof legacyAngle === 'number' && Number.isFinite(legacyAngle)) {
    return legacyAngle;
  }
  return 0;
}

export async function acquireScreenWakeLock(): Promise<WakeLockSentinel | null> {
  if (
    typeof navigator === 'undefined' ||
    !('wakeLock' in navigator) ||
    typeof navigator.wakeLock?.request !== 'function'
  ) {
    return null;
  }

  try {
    return await navigator.wakeLock.request('screen');
  } catch {
    return null;
  }
}

export async function requestAppFullscreen(el: HTMLElement): Promise<boolean> {
  if (!el) {
    return false;
  }
  try {
    if (typeof el.requestFullscreen === 'function') {
      await el.requestFullscreen();
      return true;
    }
    const webkitEl = el as WebkitFullscreenElement;
    if (typeof webkitEl.webkitRequestFullscreen === 'function') {
      await webkitEl.webkitRequestFullscreen();
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function exitAppFullscreen(): Promise<void> {
  if (typeof document === 'undefined') {
    return;
  }
  const webkitDoc = document as WebkitFullscreenDocument;
  try {
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      await document.exitFullscreen();
    } else if (
      webkitDoc.webkitFullscreenElement &&
      typeof webkitDoc.webkitExitFullscreen === 'function'
    ) {
      await webkitDoc.webkitExitFullscreen();
    }
  } catch {
    // Ignore errors when exiting fullscreen outside active state
  }
}

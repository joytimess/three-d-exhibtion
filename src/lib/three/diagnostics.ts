/** Snapshot published to `window.__EXHIBITION_DIAG__` when `?diag=1` is set. */
export interface SceneDiagSnapshot {
  /** Rolling average over the last 60 frames. */
  fps: number;
  textures: number;
  geometries: number;
  drawCalls: number;
  /** Contract node names missing from museum_layout_c.glb (empty = all present). */
  contractMissing: string[];
  remoteAvatars: number;
}

export function isDiagEnabled(search: string): boolean {
  return new URLSearchParams(search).get('diag') === '1';
}

/**
 * Rolling FPS over the last `windowSize` frame deltas. Zero, negative and
 * non-finite deltas are ignored and return the current value unchanged.
 */
export function createFpsMeter(windowSize = 60): {
  push(deltaSeconds: number): number;
} {
  const samples = new Float64Array(windowSize);
  let count = 0;
  let head = 0;
  let sum = 0;

  return {
    push(deltaSeconds: number): number {
      if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
        return sum > 0 ? count / sum : 0;
      }
      if (count === windowSize) {
        sum -= samples[head];
      } else {
        count++;
      }
      samples[head] = deltaSeconds;
      sum += deltaSeconds;
      head = (head + 1) % windowSize;
      return sum > 0 ? count / sum : 0;
    },
  };
}

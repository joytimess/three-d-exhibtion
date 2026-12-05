import * as THREE from 'three';

/**
 * Procedural clear-day sky (PRD FR-01). Permanent daylight: blue zenith fading
 * to a warm horizon, seen through the glass, clerestory and oculus. Vertex
 * colors keep it to one draw call and no texture upload.
 */
export const CLEAR_DAY_SKY_COLORS = {
  zenith: '#3d7cc9',
  upper: '#7fb2e5',
  horizon: '#f3dcb8',
  ground: '#d8c6a5',
} as const;

export const CLEAR_DAY_SKY_RADIUS_M = 120;

const COLOR_ZENITH = new THREE.Color(CLEAR_DAY_SKY_COLORS.zenith);
const COLOR_UPPER = new THREE.Color(CLEAR_DAY_SKY_COLORS.upper);
const COLOR_HORIZON = new THREE.Color(CLEAR_DAY_SKY_COLORS.horizon);
const COLOR_GROUND = new THREE.Color(CLEAR_DAY_SKY_COLORS.ground);

/**
 * `normalizedY` in [-1, 1] (vertex y / radius). Interpolated in linear color
 * space. Out-of-range or non-finite input is clamped.
 *   -1 → ground, 0 → horizon, 0.25 → upper, 1 → zenith.
 */
export function skyColorAtElevation(
  normalizedY: number,
  out: THREE.Color
): THREE.Color {
  const y = Number.isFinite(normalizedY)
    ? Math.min(1, Math.max(-1, normalizedY))
    : 0;
  if (y <= 0) {
    return out.lerpColors(COLOR_GROUND, COLOR_HORIZON, y + 1);
  }
  if (y <= 0.25) {
    return out.lerpColors(COLOR_HORIZON, COLOR_UPPER, y / 0.25);
  }
  return out.lerpColors(COLOR_UPPER, COLOR_ZENITH, (y - 0.25) / 0.75);
}

export function buildClearDaySkyGeometry(
  radius: number = CLEAR_DAY_SKY_RADIUS_M
): THREE.SphereGeometry {
  const geometry = new THREE.SphereGeometry(radius, 32, 20);
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const scratch = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    skyColorAtElevation(position.getY(i) / radius, scratch);
    colors[i * 3] = scratch.r;
    colors[i * 3 + 1] = scratch.g;
    colors[i * 3 + 2] = scratch.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/** Unlit, untoned material so the sky keeps its daylight colors under ACES. */
export function createClearDaySkyMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
}

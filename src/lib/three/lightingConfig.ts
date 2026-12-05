import * as THREE from 'three';

/** Hybrid lighting values from PRD FR-01. Permanent clear-day, no night mode. */
export const HYBRID_LIGHTING = {
  toneMappingExposure: 1.05,
  environmentIntensity: 0.65,
  roomEnvironmentSigma: 0.04,
  hemisphere: { sky: 0xfff8ec, ground: 0x6e5643, intensity: 0.75 },
  sun: {
    color: 0xfff4e0,
    intensity: 1.1,
    position: [10, 22, 8] as [number, number, number],
  },
} as const;

export function applyHybridToneMapping(
  gl: Pick<THREE.WebGLRenderer, 'toneMapping' | 'toneMappingExposure'>
): void {
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = HYBRID_LIGHTING.toneMappingExposure;
}

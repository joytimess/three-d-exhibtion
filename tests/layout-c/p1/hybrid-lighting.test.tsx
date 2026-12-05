import React from 'react';
import { render } from '@testing-library/react';
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HYBRID_LIGHTING,
  applyHybridToneMapping,
} from '@/lib/three/lightingConfig';

const { disposeSpy, createEnvSpy, scenes } = vi.hoisted(() => {
  const disposeSpy = vi.fn();
  return {
    disposeSpy,
    createEnvSpy: vi.fn(() => ({
      texture: { isTexture: true, name: 'room-env' },
      dispose: disposeSpy,
    })),
    scenes: { current: null as unknown as { environment: unknown; environmentIntensity: number } },
  };
});

vi.mock('@react-three/fiber', () => ({
  useThree: () => ({ gl: {}, scene: scenes.current }),
}));

vi.mock('@/lib/three/roomEnvironment', () => ({
  createRoomEnvironmentMap: createEnvSpy,
}));

import { HybridLighting } from '@/components/three/HybridLighting';

describe('applyHybridToneMapping', () => {
  it('sets ACES 1.05', () => {
    const gl = { toneMapping: THREE.NoToneMapping, toneMappingExposure: 1 };
    applyHybridToneMapping(gl);
    expect(gl.toneMapping).toBe(THREE.ACESFilmicToneMapping);
    expect(gl.toneMappingExposure).toBe(1.05);
  });
});

describe('HYBRID_LIGHTING PRD values', () => {
  it('matches FR-01 numbers', () => {
    expect(HYBRID_LIGHTING.toneMappingExposure).toBe(1.05);
    expect(HYBRID_LIGHTING.environmentIntensity).toBe(0.65);
    expect(HYBRID_LIGHTING.roomEnvironmentSigma).toBe(0.04);
    expect(HYBRID_LIGHTING.hemisphere).toEqual({
      sky: 0xfff8ec,
      ground: 0x6e5643,
      intensity: 0.75,
    });
    expect(HYBRID_LIGHTING.sun.color).toBe(0xfff4e0);
    expect(HYBRID_LIGHTING.sun.intensity).toBe(1.1);
    expect([...HYBRID_LIGHTING.sun.position]).toEqual([10, 22, 8]);
  });
});

describe('HybridLighting', () => {
  beforeEach(() => {
    disposeSpy.mockClear();
    createEnvSpy.mockClear();
    scenes.current = new THREE.Scene() as unknown as typeof scenes.current;
  });

  it('renders exactly one hemisphere + one directional with no point/spot/ambient light', () => {
    const { container } = render(React.createElement(HybridLighting));

    expect(container.querySelectorAll('hemispherelight')).toHaveLength(1);
    expect(container.querySelectorAll('directionallight')).toHaveLength(1);
    expect(
      container.querySelectorAll('pointlight, spotlight, ambientlight')
    ).toHaveLength(0);
  });

  it('assigns PMREM environment with intensity 0.65', () => {
    render(React.createElement(HybridLighting));

    const scene = scenes.current as unknown as THREE.Scene;
    expect(createEnvSpy).toHaveBeenCalledTimes(1);
    expect(scene.environment).toEqual({ isTexture: true, name: 'room-env' });
    expect(scene.environmentIntensity).toBe(0.65);
  });

  it('disposes PMREM env on unmount', () => {
    const { unmount } = render(React.createElement(HybridLighting));
    unmount();

    const scene = scenes.current as unknown as THREE.Scene;
    expect(scene.environment).toBeNull();
    expect(disposeSpy).toHaveBeenCalledTimes(1);
  });
});

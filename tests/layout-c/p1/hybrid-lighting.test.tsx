import React from 'react';
import { render } from '@testing-library/react';
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HYBRID_LIGHTING,
  applyHybridToneMapping,
  configureMuseumShadowsAndLighting,
} from '@/lib/three/lightingConfig';

const { disposeSpy, createEnvSpy, scenes } = vi.hoisted(() => {
  const disposeSpy = vi.fn();
  return {
    disposeSpy,
    createEnvSpy: vi.fn(() => ({
      texture: { isTexture: true, name: 'room-env' },
      dispose: disposeSpy,
    })),
    scenes: {
      current: null as unknown as {
        environment: unknown;
        environmentIntensity: number;
      },
    },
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
  it('sets ACESFilmicToneMapping and enables PCFSoftShadowMap when shadowMap is present', () => {
    const gl = {
      toneMapping: THREE.NoToneMapping as THREE.ToneMapping,
      toneMappingExposure: 1,
      shadowMap: {
        enabled: false,
        type: THREE.BasicShadowMap as THREE.ShadowMapType,
      },
    };
    applyHybridToneMapping(gl);
    expect(gl.toneMapping).toBe(THREE.ACESFilmicToneMapping);
    expect(gl.toneMappingExposure).toBe(HYBRID_LIGHTING.toneMappingExposure);
    expect(gl.shadowMap.enabled).toBe(true);
    expect(gl.shadowMap.type).toBe(THREE.PCFSoftShadowMap);
  });
});

describe('HYBRID_LIGHTING realistic shadow balance', () => {
  it('provides balanced daylight key, warm fill, and soft 2048 shadow config', () => {
    expect(HYBRID_LIGHTING.toneMappingExposure).toBeCloseTo(1.02, 2);
    expect(HYBRID_LIGHTING.environmentIntensity).toBeCloseTo(0.54, 2);
    expect(HYBRID_LIGHTING.roomEnvironmentSigma).toBe(0.04);
    expect(HYBRID_LIGHTING.hemisphere.intensity).toBeLessThan(0.7);
    expect(HYBRID_LIGHTING.sun.intensity).toBeGreaterThan(1.2);
    expect(HYBRID_LIGHTING.shadow.mapSize).toBe(2048);
    expect(HYBRID_LIGHTING.shadow.radius).toBeGreaterThanOrEqual(2);
  });
});

describe('configureMuseumShadowsAndLighting', () => {
  it('sets shell zones to receive-only, keeps helpers/glass shadow-free, and casts from props', () => {
    const root = new THREE.Group();

    const plasterMat = new THREE.MeshStandardMaterial({
      name: 'MAT_Warm_Ivory_Plaster_Z1',
      emissiveMap: new THREE.Texture(),
      emissiveIntensity: 1,
    });
    const shell = new THREE.Mesh(new THREE.BoxGeometry(), plasterMat);
    shell.name = 'Shell_Zone1_South';

    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(),
      new THREE.MeshStandardMaterial({ name: 'MAT_Clear_Glass' })
    );
    glass.name = 'Shell_Lounge_WindowGlass';

    const collider = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    collider.name = 'Collider_Wall';

    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    pedestal.name = 'OBJ_Booth_Pedestal_01';

    const statue = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    statue.name = 'Joseph_Plateau_Bust';

    root.add(shell, glass, collider, pedestal, statue);
    configureMuseumShadowsAndLighting(root);

    expect(shell.castShadow).toBe(false);
    expect(shell.receiveShadow).toBe(true);
    expect(plasterMat.emissiveIntensity).toBe(
      HYBRID_LIGHTING.bakedEmissiveIntensity.plaster
    );

    expect(glass.castShadow).toBe(false);
    expect(glass.receiveShadow).toBe(false);
    expect(collider.castShadow).toBe(false);
    expect(collider.receiveShadow).toBe(false);

    expect(pedestal.castShadow).toBe(true);
    expect(pedestal.receiveShadow).toBe(true);
    expect(statue.castShadow).toBe(true);
    expect(statue.receiveShadow).toBe(true);
  });
});

describe('HybridLighting', () => {
  beforeEach(() => {
    disposeSpy.mockClear();
    createEnvSpy.mockClear();
    scenes.current = new THREE.Scene() as unknown as typeof scenes.current;
  });

  it('renders exactly one hemisphere + one shadow-casting directional with no point/spot/ambient light', () => {
    const { container } = render(React.createElement(HybridLighting));

    expect(container.querySelectorAll('hemispherelight')).toHaveLength(1);
    const suns = container.querySelectorAll('directionallight');
    expect(suns).toHaveLength(1);
    expect(
      container.querySelectorAll('pointlight, spotlight, ambientlight')
    ).toHaveLength(0);
  });

  it('assigns PMREM environment with calibrated intensity', () => {
    render(React.createElement(HybridLighting));

    const scene = scenes.current as unknown as THREE.Scene;
    expect(createEnvSpy).toHaveBeenCalledTimes(1);
    expect(scene.environment).toEqual({ isTexture: true, name: 'room-env' });
    expect(scene.environmentIntensity).toBe(HYBRID_LIGHTING.environmentIntensity);
  });

  it('disposes PMREM env on unmount', () => {
    const { unmount } = render(React.createElement(HybridLighting));
    unmount();

    const scene = scenes.current as unknown as THREE.Scene;
    expect(scene.environment).toBeNull();
    expect(disposeSpy).toHaveBeenCalledTimes(1);
  });
});

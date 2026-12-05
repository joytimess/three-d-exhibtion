import React from 'react';
import * as THREE from 'three';
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoothWithCategory } from '@/types/database';
import type { SlotAnchor } from '@/lib/three/layoutC';
import { slotModelGroupProps } from '@/lib/three/boothSlotPlacement';
import { fitGlbToSlotVolume } from '@/lib/three/normalize';

// Jsdom cannot read a group's world transform or userData, so placement is asserted
// through slotModelGroupProps (the exact props the component spreads) and the DOM name.
const { mockUseGLTF, mockUseGLTFClear, mockDisposeObject3D } = vi.hoisted(() => {
  const cache = new Map<string, { scene: THREE.Group; animations: THREE.AnimationClip[] }>();
  const clear = vi.fn((url?: string) => {
    if (url) cache.delete(url);
    else cache.clear();
  });
  const useGltf = Object.assign(
    vi.fn((url: string) => {
      if (url.includes('broken')) {
        throw new Error('404 GLB');
      }
      let entry = cache.get(url);
      if (!entry) {
        const scene = new THREE.Group();
        scene.add(
          new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial())
        );
        entry = { scene, animations: [] };
        cache.set(url, entry);
      }
      return entry;
    }),
    { clear }
  );
  return {
    mockUseGLTF: useGltf,
    mockUseGLTFClear: clear,
    mockDisposeObject3D: vi.fn(),
  };
});

vi.mock('@react-three/drei', () => ({
  useGLTF: mockUseGLTF,
  Text: ({ children, ...props }: { children?: React.ReactNode; [key: string]: unknown }) =>
    React.createElement('div', { 'data-testid': 'drei-text', ...props }, children),
}));

vi.mock('@/lib/three/dispose', async () => {
  const actual = await vi.importActual<typeof import('@/lib/three/dispose')>(
    '@/lib/three/dispose'
  );
  return {
    ...actual,
    disposeObject3D: (...args: Parameters<typeof actual.disposeObject3D>) => {
      mockDisposeObject3D(...args);
      return actual.disposeObject3D(...args);
    },
  };
});

import { BoothSlot } from '@/components/three/BoothSlot';

const ANCHOR: SlotAnchor = {
  slotIndex: 0,
  position: [-20.08, 1.0, -4.4],
  yaw: -Math.PI / 2,
  posterPosition: [-20.08, 2.2, -5.0],
  posterYaw: 0,
};

const ANCHOR_2: SlotAnchor = { ...ANCHOR, slotIndex: 1, position: [-18.0, 1.0, -4.4] };

const BOOTH: BoothWithCategory = {
  id: 'booth-1',
  owner_id: 'owner-1',
  title: 'Phenakistoscope 1833',
  description: 'Piringan ilusi optik berputar',
  category_id: 'cat-6',
  category: { id: 'cat-6', slug: 'phenakistoscope', name: 'Phenakistoscope' },
  model_url: 'https://example.test/models/phenakistoscope.glb',
  poster_url: 'https://example.test/posters/phenakistoscope.webp',
  interaction_type: 'axis_spin',
  spin_axis: 'z',
  default_rpm: 45,
  max_rpm: 120,
  status: 'published',
  slot_index: 0,
  created_at: '2026-12-04T00:00:00Z',
  updated_at: '2026-12-04T00:00:00Z',
} as BoothWithCategory;

describe('Plan-04 Task 3: BoothSlot for Layout C', () => {
  beforeEach(() => {
    mockUseGLTF.mockClear();
    mockUseGLTFClear.mockClear();
    mockDisposeObject3D.mockClear();
  });

  it('mounts the model on the Slot_Model anchor and fits it inside the safe volume', () => {
    const props = slotModelGroupProps(0, ANCHOR, BOOTH.id);
    expect(props.name).toBe('Slot_Model_01');
    expect(props.position).toEqual([-20.08, 1.0, -4.4]);
    expect(props.rotation[1]).toBeCloseTo(-Math.PI / 2);

    // Same transform the component applies: a fitted model under the anchor group.
    const model = new THREE.Group();
    model.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 3, 0.2)));
    fitGlbToSlotVolume(model);
    const group = new THREE.Group();
    group.position.set(...props.position);
    group.rotation.set(...props.rotation);
    group.add(model);
    group.updateMatrixWorld(true);

    const world = new THREE.Box3().setFromObject(group);
    const size = world.getSize(new THREE.Vector3());
    expect(world.min.y).toBeCloseTo(1.0, 5);
    expect(size.y).toBeLessThanOrEqual(0.85 + 1e-6);
  });

  it('renders the Slot_Model group in the DOM for an active booth', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { container } = render(
      <BoothSlot booth={BOOTH} slotIndex={0} anchor={ANCHOR} posterMesh={null} zone="active" />
    );

    expect(mockUseGLTF).toHaveBeenCalledWith(BOOTH.model_url);
    expect(container.querySelector('[name="Slot_Model_01"]')).not.toBeNull();
    consoleErrorSpy.mockRestore();
  });

  it('tags the model group for pointer intent', () => {
    const props = slotModelGroupProps(0, ANCHOR, 'booth-1');
    expect(props.userData).toEqual({ boothId: 'booth-1', interactable: 'model' });
  });

  it('placeholder zone loads no model', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { container } = render(
      <BoothSlot booth={BOOTH} slotIndex={0} anchor={ANCHOR} posterMesh={null} zone="placeholder" />
    );

    expect(mockUseGLTF).not.toHaveBeenCalled();
    expect(container.querySelector('[name="Slot_Model_01"]')).toBeNull();
    consoleErrorSpy.mockRestore();
  });

  it('unloaded zone renders nothing', () => {
    const { container } = render(
      <BoothSlot booth={BOOTH} slotIndex={0} anchor={ANCHOR} posterMesh={null} zone="unloaded" />
    );

    expect(container.innerHTML).toBe('');
    expect(mockUseGLTF).not.toHaveBeenCalled();
  });

  it('isolates a failing model: its boundary shows the title and the other slot still mounts', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const broken: BoothWithCategory = {
      ...BOOTH,
      id: 'booth-bad',
      title: 'Karya Rusak',
      model_url: 'https://example.test/models/broken.glb',
    };
    const healthy: BoothWithCategory = { ...BOOTH, id: 'booth-good' };

    const { container, getByText } = render(
      <>
        <BoothSlot booth={broken} slotIndex={0} anchor={ANCHOR} posterMesh={null} zone="active" />
        <BoothSlot booth={healthy} slotIndex={1} anchor={ANCHOR_2} posterMesh={null} zone="active" />
      </>
    );

    expect(getByText(/Karya Rusak/)).toBeTruthy();
    expect(container.querySelector('[name="Slot_Model_02"]')).not.toBeNull();
    consoleErrorSpy.mockRestore();
  });

  it('disposes the fitted clone on unmount', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { unmount } = render(
      <BoothSlot booth={BOOTH} slotIndex={0} anchor={ANCHOR} posterMesh={null} zone="active" />
    );
    expect(mockDisposeObject3D).not.toHaveBeenCalled();

    unmount();

    expect(mockDisposeObject3D).toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });
});

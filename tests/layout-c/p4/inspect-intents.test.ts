import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HERO_EXHIBIT_ID,
  resolveInspectableBooth,
  routeInspectIntent,
} from '@/lib/exhibition/heroExhibit';
import { useExhibitionStore, type CameraPose } from '@/stores/exhibitionStore';
import type { BoothWithCategory } from '@/types/database';

const POSE: CameraPose = { position: [1, 1.6, 2], yaw: 0.5, pitch: 0 };

function makeBooth(id: string, overrides: Partial<BoothWithCategory> = {}): BoothWithCategory {
  return {
    id,
    owner_id: 'admin-1',
    title: `Karya ${id}`,
    description: '',
    model_url: `https://example.test/${id}.glb`,
    poster_url: `https://example.test/${id}.webp`,
    interaction_type: 'axis_spin',
    spin_axis: 'z',
    default_rpm: 45,
    max_rpm: 120,
    status: 'published',
    rejection_reason: null,
    slot_index: 0,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    category_id: 'cat-1',
    category: null,
    ...overrides,
  } as BoothWithCategory;
}

describe('Plan-04 Task 5: inspect intents', () => {
  beforeEach(() => {
    useExhibitionStore.setState({
      booths: [],
      activeModal: 'none',
      selectedBoothId: null,
      cameraReturnPose: null,
      inspectRpm: 0,
      isPlaying: false,
    });
  });

  it('routes poster, model and hero intents to the matching store action', () => {
    const store = {
      openPoster: vi.fn(),
      openInspect3D: vi.fn(),
      openHeroInspect: vi.fn(),
    };

    routeInspectIntent({ kind: 'booth', boothId: 'b1', target: 'poster' }, POSE, store);
    expect(store.openPoster).toHaveBeenCalledWith('b1', POSE);

    routeInspectIntent({ kind: 'booth', boothId: 'b1', target: 'model' }, POSE, store);
    expect(store.openInspect3D).toHaveBeenCalledWith('b1', POSE);

    routeInspectIntent({ kind: 'hero' }, POSE, store);
    expect(store.openHeroInspect).toHaveBeenCalledWith(POSE);
  });

  it('resolves the hero before the booths', () => {
    expect(resolveInspectableBooth(HERO_EXHIBIT_ID, [])?.title).toBe(
      'Joseph Plateau (1801–1883)'
    );
    // A booth that happens to carry the hero id never shadows the hero.
    const shadow = makeBooth(HERO_EXHIBIT_ID, { title: 'Bayangan' });
    expect(resolveInspectableBooth(HERO_EXHIBIT_ID, [shadow])?.title).toBe(
      'Joseph Plateau (1801–1883)'
    );
  });

  it('resolves a published booth from the list and returns null for unknown or empty ids', () => {
    const booth = makeBooth('b1');
    expect(resolveInspectableBooth('b1', [booth])).toBe(booth);
    expect(resolveInspectableBooth('nope', [booth])).toBeNull();
    expect(resolveInspectableBooth(null, [booth])).toBeNull();
  });

  it('openHeroInspect opens the inspect modal on the hero and keeps the return pose', () => {
    useExhibitionStore.getState().openHeroInspect(POSE);

    const state = useExhibitionStore.getState();
    expect(state.activeModal).toBe('inspect3d');
    expect(state.selectedBoothId).toBe(HERO_EXHIBIT_ID);
    expect(state.cameraReturnPose).toEqual(POSE);
  });

  it('openHeroInspect resets the RPM a previous booth left behind', () => {
    useExhibitionStore.getState().setBooths([makeBooth('b1', { default_rpm: 45 })]);
    useExhibitionStore.getState().openInspect3D('b1', POSE);
    expect(useExhibitionStore.getState().isPlaying).toBe(true);

    useExhibitionStore.getState().openHeroInspect(POSE);

    const state = useExhibitionStore.getState();
    expect(state.inspectRpm).toBe(0);
    expect(state.isPlaying).toBe(false);
  });
});

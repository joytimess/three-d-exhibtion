import { describe, it, expect, beforeEach } from 'vitest';
import {
  buildPreTourManifest,
  computePreTourProgress,
  PRE_TOUR_STAGE_WEIGHTS,
} from '@/lib/loading/preTour';
import {
  selectBadBoothIds,
  usePreTourStore,
} from '@/stores/preTourStore';
import type { SlotAnchor } from '@/lib/three/layoutC';
import type { BoothWithCategory } from '@/types/database';

function makeBooth(id: string, slotIndex: number): BoothWithCategory {
  return {
    id,
    owner_id: 'a1',
    title: `Karya ${id}`,
    description: 'Deskripsi panjang alat animasi pra-sinema.',
    category_id: 'c1',
    category: { id: 'c1', slug: 'thaumatrope', name: 'Thaumatrope' },
    model_url: `https://example.com/models/a/${id}.glb`,
    poster_url: `https://example.com/posters/a/${id}.webp`,
    interaction_type: 'static',
    spin_axis: null,
    default_rpm: 0,
    max_rpm: 120,
    status: 'published',
    slot_index: slotIndex,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };
}

const anchorNear: SlotAnchor = {
  slotIndex: 0,
  position: [3, 1, -14],
  yaw: 0,
  posterPosition: [3, 2, -14],
  posterYaw: 0,
};

const anchorFar: SlotAnchor = {
  slotIndex: 1,
  position: [3, 1, 10],
  yaw: 0,
  posterPosition: [3, 2, 10],
  posterYaw: 0,
};

describe('M4.3 Pre-tour manifest and weighted progress store', () => {
  beforeEach(() => {
    usePreTourStore.getState().reset();
  });

  it('weights stages 10/40/20/30 and excludes booths beyond 14m', () => {
    expect(PRE_TOUR_STAGE_WEIGHTS).toEqual({
      metadata: 0.1,
      building: 0.4,
      avatars: 0.2,
      works: 0.3,
    });

    const items = buildPreTourManifest(
      [makeBooth('b1', 0), makeBooth('b2', 1)],
      [anchorNear, anchorFar],
      [0, 1.6, -18]
    );

    expect(items.some((i) => i.id === 'model:b1')).toBe(true);
    expect(items.some((i) => i.id === 'poster:b1')).toBe(true);
    expect(items.some((i) => i.id === 'model:b2')).toBe(false);

    const progress = computePreTourProgress(items, new Set(['metadata', 'building']));
    expect(progress.percent).toBe(50);
    expect(progress.stage).toBe('avatars');
  });

  it('never reports 100 until every item is done', () => {
    const items = buildPreTourManifest(
      [makeBooth('b1', 0)],
      [anchorNear],
      [0, 1.6, -18]
    );
    const almostAll = new Set(items.slice(0, -1).map((i) => i.id));
    expect(computePreTourProgress(items, almostAll).percent).toBeLessThan(100);
    const all = new Set(items.map((i) => i.id));
    expect(computePreTourProgress(items, all).percent).toBe(100);
  });

  it('booth failure is non-fatal and recorded in selectBadBoothIds (Review Focus #2)', () => {
    const items = buildPreTourManifest(
      [makeBooth('b1', 0)],
      [anchorNear],
      [0, 1.6, -18]
    );
    const store = usePreTourStore.getState();
    store.begin(items);
    store.markDone('metadata');
    store.markDone('building');
    store.markDone('avatar:terracotta');
    store.markDone('avatar:sage');
    store.markDone('avatar:charcoal');
    store.markFailed('model:b1', '404');
    store.markDone('poster:b1');

    const finalState = usePreTourStore.getState();
    expect(finalState.status).toBe('ready');
    expect(selectBadBoothIds(finalState)).toEqual(['b1']);
  });

  it('building failure is fatal and retry resets failed fatal items to loading', () => {
    const items = buildPreTourManifest([], [], [0, 1.6, -18]);
    usePreTourStore.getState().begin(items);
    usePreTourStore.getState().markFailed('building', 'network');
    expect(usePreTourStore.getState().status).toBe('error');

    usePreTourStore.getState().retry();
    expect(usePreTourStore.getState().status).toBe('loading');
    expect(usePreTourStore.getState().failed.building).toBeUndefined();
  });

  it('percent never decreases when work items are appended after building loads', () => {
    const initial = buildPreTourManifest([], [], [0, 1.6, -18]);
    usePreTourStore.getState().begin(initial);
    usePreTourStore.getState().markDone('metadata');
    usePreTourStore.getState().markDone('building');
    const before = usePreTourStore.getState().percent;

    const withWorks = buildPreTourManifest(
      [makeBooth('b1', 0)],
      [anchorNear],
      [0, 1.6, -18]
    ).filter((i) => i.stage === 'works');
    usePreTourStore.getState().appendItems(withWorks);

    expect(usePreTourStore.getState().percent).toBeGreaterThanOrEqual(before);
  });
});

import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CollectionShowcase } from '@/components/home/CollectionShowcase';
import {
  filterWorksByCategory,
  shuffleWorks,
  stepIndex,
  swipeDelta,
  toShowcaseWork,
  type ShowcaseWork,
} from '@/lib/home/showcase';
import type { BoothWithCategory } from '@/types/database';

const work = (id: string, slug: string | null, name: string | null): ShowcaseWork => ({
  id,
  title: `Karya ${id}`,
  modelUrl: `/m/${id}.glb`,
  categorySlug: slug,
  categoryName: name,
  interactionType: 'static',
  spinAxis: null,
  defaultRpm: 0,
});

const WORKS = [
  work('a', 'zoetrope', 'Zoetrope'),
  work('b', 'zoetrope', 'Zoetrope'),
  work('c', 'praxinoscope', 'Praxinoscope'),
];

// jsdom has no PointerEvent, so clientX would be dropped; MouseEvent carries it.
if (typeof window.PointerEvent === 'undefined') {
  (window as unknown as { PointerEvent: typeof MouseEvent }).PointerEvent = MouseEvent;
}

describe('showcase helpers', () => {
  it('shuffles without losing or duplicating works', () => {
    const out = shuffleWorks(WORKS, () => 0.3);
    expect(out.map((w) => w.id).sort()).toEqual(['a', 'b', 'c']);
    expect(WORKS.map((w) => w.id)).toEqual(['a', 'b', 'c']);
  });

  it('filters by category and keeps all when none is chosen', () => {
    expect(filterWorksByCategory(WORKS, 'zoetrope')).toHaveLength(2);
    expect(filterWorksByCategory(WORKS, null)).toHaveLength(3);
    expect(filterWorksByCategory(WORKS, 'zoopraxiscope')).toHaveLength(0);
  });

  it('wraps the index in both directions', () => {
    expect(stepIndex(2, 1, 3)).toBe(0);
    expect(stepIndex(0, -1, 3)).toBe(2);
    expect(stepIndex(0, 1, 0)).toBe(0);
  });

  it('turns a horizontal drag into a step only past the threshold', () => {
    expect(swipeDelta(-80)).toBe(1);
    expect(swipeDelta(80)).toBe(-1);
    expect(swipeDelta(10)).toBe(0);
  });

  it('skips booths without a model and tolerates a missing category', () => {
    expect(toShowcaseWork({ id: 'x' } as BoothWithCategory)).toBeNull();
    const mapped = toShowcaseWork({
      id: 'y',
      title: 'Y',
      model_url: '/y.glb',
      category: null,
      interaction_type: 'axis_spin',
      spin_axis: 'z',
      default_rpm: 20,
    } as BoothWithCategory);
    expect(mapped).toMatchObject({ id: 'y', categorySlug: null, spinAxis: 'z' });
  });
});

describe('CollectionShowcase', () => {
  it('lists the six categories with how many works each holds', () => {
    render(<CollectionShowcase works={WORKS} />);
    expect(screen.getByRole('button', { name: /Zoetrope/ })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByLabelText('2 karya')).toBeInTheDocument();
  });

  it('shows a counter, steps with the arrows, and filters on a category click', () => {
    render(<CollectionShowcase works={WORKS} />);
    expect(screen.getByText(/01 \/ 03/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Karya berikutnya' }));
    expect(screen.getByText(/02 \/ 03/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Praxinoscope/ }));
    expect(screen.getByText(/01 \/ 01/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Karya berikutnya' })).toBeNull();
    expect(screen.getByRole('button', { name: /Praxinoscope/ })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: /Praxinoscope/ }));
    expect(screen.getByText(/01 \/ 03/)).toBeInTheDocument();
  });

  it('moves to the next work on a left swipe', () => {
    render(<CollectionShowcase works={WORKS} />);
    const carousel = screen.getByRole('group', { name: 'Karya unggulan 3D' });
    fireEvent.pointerDown(carousel, { clientX: 300 });
    fireEvent.pointerUp(carousel, { clientX: 180 });
    expect(screen.getByText(/02 \/ 03/)).toBeInTheDocument();
  });

  it('explains an empty category instead of leaving a blank stage', () => {
    render(<CollectionShowcase works={WORKS} />);
    fireEvent.click(screen.getByRole('button', { name: /Zoopraxiscope/ }));
    expect(screen.getByText(/Belum ada karya Zoopraxiscope/)).toBeInTheDocument();
  });
});

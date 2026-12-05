import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { filterBooths } from '@/lib/exhibition/directory';
import { CategoryBadge } from '@/components/exhibition/CategoryBadge';
import { LobbyDirectoryBoard } from '@/components/exhibition/LobbyDirectoryBoard';
import { PosterInspectModal } from '@/components/exhibition/PosterInspectModal';
import { Inspect3DModal } from '@/components/exhibition/Inspect3DModal';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import type { BoothWithCategory, Category } from '@/types/database';

vi.mock('next/dynamic', () => ({
  default: () => () => <div data-testid="mock-3d" />,
}));

const CATEGORIES: Category[] = [
  { id: 'c1', slug: 'thaumatrope', name: 'Thaumatrope', sort_order: 1, created_at: '2026-01-01T00:00:00Z' },
  { id: 'c2', slug: 'zoetrope', name: 'Zoetrope', sort_order: 2, created_at: '2026-01-01T00:00:00Z' },
  { id: 'c3', slug: 'flipbook-kineograph', name: 'Flipbook / Kineograph', sort_order: 3, created_at: '2026-01-01T00:00:00Z' },
  { id: 'c4', slug: 'praxinoscope', name: 'Praxinoscope', sort_order: 4, created_at: '2026-01-01T00:00:00Z' },
  { id: 'c5', slug: 'zoopraxiscope', name: 'Zoopraxiscope', sort_order: 5, created_at: '2026-01-01T00:00:00Z' },
  { id: 'c6', slug: 'phenakistoscope', name: 'Phenakistoscope', sort_order: 6, created_at: '2026-01-01T00:00:00Z' },
];

const BOOTHS: BoothWithCategory[] = [
  {
    id: 'b1',
    owner_id: 'a1',
    title: 'Kuda Zoetrope',
    description: 'Silinder animasi optik.',
    category_id: 'c2',
    category: { id: 'c2', slug: 'zoetrope', name: 'Zoetrope' },
    model_url: 'https://x/1.glb',
    poster_url: 'https://x/1.webp',
    interaction_type: 'axis_spin',
    spin_axis: 'y',
    default_rpm: 30,
    max_rpm: 120,
    status: 'published',
    slot_index: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'b2',
    owner_id: 'a1',
    title: 'Cermin Animasi',
    description: 'Alat optik cermin berputar.',
    category_id: 'c4',
    category: { id: 'c4', slug: 'praxinoscope', name: 'Praxinoscope' },
    model_url: 'https://x/2.glb',
    poster_url: 'https://x/2.webp',
    interaction_type: 'axis_spin',
    spin_axis: 'y',
    default_rpm: 30,
    max_rpm: 120,
    status: 'published',
    slot_index: 1,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
];

describe('M4.7 Pre-cinema category badges and visitor directory filter', () => {
  beforeEach(() => {
    useExhibitionStore.setState({
      booths: BOOTHS,
      activeModal: 'none',
      selectedBoothId: null,
    });
  });

  it('filters by category id and matches category name in search query', () => {
    expect(filterBooths(BOOTHS, '', 'c2').map((b) => b.id)).toEqual(['b1']);
    expect(filterBooths(BOOTHS, 'praxino', 'all').map((b) => b.id)).toEqual(['b2']);
  });

  it('LobbyDirectoryBoard renders Semua + 6 category chips with counts and empty category message', () => {
    render(
      <LobbyDirectoryBoard
        booths={BOOTHS}
        categories={CATEGORIES}
        onTeleportToBooth={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: /Semua.*2/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Thaumatrope.*0/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Zoetrope.*1/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Praxinoscope.*1/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Thaumatrope/i }));
    expect(screen.getByText('Belum ada karya di kategori ini.')).toBeInTheDocument();
  });

  it('CategoryBadge renders nothing for null category and renders badge name when present', () => {
    const { container, rerender } = render(<CategoryBadge category={null} />);
    expect(container.innerHTML).toBe('');

    rerender(<CategoryBadge category={{ id: 'c2', slug: 'zoetrope', name: 'Zoetrope' }} />);
    expect(screen.getByText('Zoetrope')).toBeInTheDocument();
  });

  it('PosterInspectModal and Inspect3DModal render the category badge', () => {
    useExhibitionStore.getState().openPoster('b1', { position: [0, 1.6, 0], yaw: 0, pitch: 0 });
    const { unmount } = render(<PosterInspectModal />);
    expect(screen.getByText('Zoetrope')).toBeInTheDocument();
    unmount();

    useExhibitionStore.getState().openInspect3D('b2', { position: [0, 1.6, 0], yaw: 0, pitch: 0 });
    render(<Inspect3DModal />);
    expect(screen.getByText('Praxinoscope')).toBeInTheDocument();
  });
});

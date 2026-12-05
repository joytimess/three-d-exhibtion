import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  buildBoothShareUrl,
  computeFrontOfBoothPose,
  filterBooths,
  resolveDeepLinkSpawnPose,
} from '@/lib/exhibition/directory';
import { LobbyDirectoryBoard } from '@/components/exhibition/LobbyDirectoryBoard';
import type { BoothWithCategory } from '@/types/database';

function makeBooth(overrides: Partial<BoothWithCategory>): BoothWithCategory {
  return {
    id: 'booth-1',
    owner_id: 'owner-1',
    title: 'Phenakistoscope Klasik',
    description: 'Piringan animasi optik abad 19',
    category_id: 'cat-6',
    category: { id: 'cat-6', slug: 'phenakistoscope', name: 'Phenakistoscope' },
    model_url: 'https://example.com/model.glb',
    poster_url: 'https://example.com/poster.webp',
    interaction_type: 'axis_spin',
    spin_axis: 'y',
    default_rpm: 30,
    max_rpm: 120,
    status: 'published',
    slot_index: 0,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('Phase 5 Task 4: Lobby Directory search, quick teleport, and /exhibition?booth deep links (FR-015)', () => {
  const booths: BoothWithCategory[] = [
    makeBooth({
      id: 'abc-123',
      title: 'Phenakistoscope Klasik',
      description: 'Cakram ilusi optik berputar',
      category_id: 'cat-6',
      category: { id: 'cat-6', slug: 'phenakistoscope', name: 'Phenakistoscope' },
      slot_index: 0,
    }),
    makeBooth({
      id: 'def-456',
      title: 'Zoetrope Silinder',
      description: 'Silinder animasi 12 frame',
      category_id: 'cat-2',
      category: { id: 'cat-2', slug: 'zoetrope', name: 'Zoetrope' },
      slot_index: 5,
    }),
    makeBooth({
      id: 'draft-789',
      title: 'Praxinoscope Draft',
      description: 'Masih draft',
      category_id: 'cat-4',
      category: { id: 'cat-4', slug: 'praxinoscope', name: 'Praxinoscope' },
      status: 'draft',
      slot_index: 6,
    }),
  ];

  it('filters booths case-insensitively by title/description and category', () => {
    expect(filterBooths(booths, 'zoetrope', 'all').map((b) => b.id)).toEqual([
      'def-456',
    ]);
    expect(filterBooths(booths, 'ILUSI', 'cat-6').map((b) => b.id)).toEqual([
      'abc-123',
    ]);
    expect(filterBooths(booths, '', 'cat-2').map((b) => b.id)).toEqual([
      'def-456',
    ]);
    expect(filterBooths(booths, '', 'all')).toHaveLength(3);
  });

  it('computes standing front-of-booth pose at y=1.6m and x=side*1.5m facing the booth', () => {
    const leftPose = computeFrontOfBoothPose(0);
    expect(leftPose.position).toEqual([-1.5, 1.6, -3]);
    expect(leftPose.yaw).toBeCloseTo(Math.PI / 2, 5);

    const rightPose = computeFrontOfBoothPose(5);
    expect(rightPose.position).toEqual([1.5, 1.6, -15]);
    expect(rightPose.yaw).toBeCloseTo(-Math.PI / 2, 5);
  });

  it('resolves valid published deep-link booth IDs and safely returns null for missing/draft IDs', () => {
    const valid = resolveDeepLinkSpawnPose('def-456', booths);
    expect(valid).not.toBeNull();
    expect(valid?.booth.id).toBe('def-456');
    expect(valid?.position).toEqual([1.5, 1.6, -15]);
    expect(valid?.yaw).toBeCloseTo(-Math.PI / 2, 5);

    expect(resolveDeepLinkSpawnPose('non-existent-id', booths)).toBeNull();
    expect(resolveDeepLinkSpawnPose('draft-789', booths)).toBeNull();
    expect(resolveDeepLinkSpawnPose(null, booths)).toBeNull();
    expect(resolveDeepLinkSpawnPose('   ', booths)).toBeNull();
  });

  it('builds clean shareable deep-link URLs', () => {
    expect(buildBoothShareUrl('https://expo.vercel.app', 'abc-123')).toBe(
      'https://expo.vercel.app/exhibition?booth=abc-123'
    );
    expect(buildBoothShareUrl('https://expo.vercel.app/', 'abc-123')).toBe(
      'https://expo.vercel.app/exhibition?booth=abc-123'
    );
  });

  it('LobbyDirectoryBoard filters, teleports on click, and copies deep link to clipboard', async () => {
    const onTeleportToBooth = vi.fn();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const publishedOnly = booths.filter((b) => b.status === 'published');
    render(
      React.createElement(LobbyDirectoryBoard, {
        booths: publishedOnly,
        onTeleportToBooth,
      })
    );

    const searchInput = screen.getByPlaceholderText(/cari karya/i);
    fireEvent.change(searchInput, { target: { value: 'Zoetrope' } });

    expect(screen.queryByText('Phenakistoscope Klasik')).toBeNull();
    expect(screen.getByText('Zoetrope Silinder')).toBeInTheDocument();

    const teleportBtn = screen.getByRole('button', { name: /teleport/i });
    fireEvent.click(teleportBtn);
    expect(onTeleportToBooth).toHaveBeenCalledTimes(1);
    expect(onTeleportToBooth).toHaveBeenCalledWith(publishedOnly[1]);

    const copyBtn = screen.getByRole('button', { name: /salin tautan/i });
    fireEvent.click(copyBtn);
    expect(writeText).toHaveBeenCalledWith(
      `${window.location.origin}/exhibition?booth=def-456`
    );
  });
});

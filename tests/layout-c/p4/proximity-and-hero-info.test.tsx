import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HERO_EXHIBIT_ID,
  JOSEPH_PLATEAU_PROFILE,
} from '@/lib/exhibition/heroExhibit';
import {
  findFacingProximityTarget,
  isInspectIntentInRange,
} from '@/lib/exhibition/proximity';
import type { SlotAnchor } from '@/lib/three/layoutC';
import type { BoothWithCategory } from '@/types/database';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import { ProximityInteractCard } from '@/components/exhibition/ProximityInteractCard';
import { PosterInspectModal } from '@/components/exhibition/PosterInspectModal';
import { Inspect3DModal } from '@/components/exhibition/Inspect3DModal';

vi.mock('next/dynamic', () => ({
  default: () => {
    return function MockInspect3DCanvas() {
      return <div data-testid="mock-inspect-3d-canvas" />;
    };
  },
}));

const BOOTH: BoothWithCategory = {
  id: 'booth-phenak',
  owner_id: 'admin-1',
  title: 'Phenakistoscope 1832',
  description: 'Cakram animasi ilusi optik dengan celah radial.',
  category_id: 'cat-6',
  category: { id: 'cat-6', slug: 'phenakistoscope', name: 'Phenakistoscope' },
  model_url: 'https://example.test/phenak.glb',
  poster_url: 'https://example.test/phenak.webp',
  interaction_type: 'axis_spin',
  spin_axis: 'z',
  default_rpm: 45,
  max_rpm: 120,
  status: 'published',
  slot_index: 0,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const ANCHOR_0: SlotAnchor = {
  slotIndex: 0,
  position: [-20.08, 1.0, -4.4],
  yaw: -Math.PI / 2,
  posterPosition: [-20.995, 2.025, -4.4],
  posterYaw: -Math.PI / 2,
};

describe('Proximity detection & Joseph Plateau curatorial info', () => {
  beforeEach(() => {
    useExhibitionStore.setState({
      booths: [BOOTH],
      activeModal: 'none',
      selectedBoothId: null,
      cameraReturnPose: null,
      inspectRpm: 0,
      isPlaying: false,
    });
  });

  it('detects when the visitor stands in front of a published booth facing it', () => {
    const slots: Array<BoothWithCategory | null> = [BOOTH];
    const anchors = new Map([[0, ANCHOR_0]]);

    // Visitor at (-18.0, 1.6, -4.4) looking toward -X (yaw = +PI/2 -> forward (-1, 0)).
    const hit = findFacingProximityTarget(
      { position: [-18.0, 1.6, -4.4], yaw: Math.PI / 2 },
      slots,
      anchors
    );
    expect(hit).toMatchObject({ kind: 'booth', booth: BOOTH, slotIndex: 0 });

    // Looking away (+X, yaw = -PI/2) returns null.
    const away = findFacingProximityTarget(
      { position: [-18.0, 1.6, -4.4], yaw: -Math.PI / 2 },
      slots,
      anchors
    );
    expect(away).toBeNull();
  });

  it('detects when the visitor faces the Joseph Plateau statue in Hall Utama', () => {
    // Standing at (0, 1.6, 11.2) looking toward +Z (yaw = PI) at statue (0, 1.1, 14.5).
    const hit = findFacingProximityTarget(
      { position: [0, 1.6, 11.2], yaw: Math.PI },
      [],
      new Map()
    );
    expect(hit?.kind).toBe('hero');
  });

  it('ProximityInteractCard exposes Detail Poster and Detail Karya 3D actions for a booth', () => {
    const onPoster = vi.fn();
    const on3D = vi.fn();
    render(
      <ProximityInteractCard
        target={{ kind: 'booth', booth: BOOTH, slotIndex: 0, distanceM: 2.0 }}
        heroDismissed={false}
        onDismissHero={vi.fn()}
        onInspectPoster={onPoster}
        onInspect3D={on3D}
        onInspectHero={vi.fn()}
      />
    );

    expect(screen.getByText(BOOTH.title)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Detail Poster/i }));
    expect(onPoster).toHaveBeenCalledWith(BOOTH.id);
    fireEvent.click(screen.getByRole('button', { name: /Detail Karya 3D/i }));
    expect(on3D).toHaveBeenCalledWith(BOOTH.id);
  });

  it('ProximityInteractCard displays Joseph Plateau biography highlights and Phenakistoscope origin', () => {
    const onHero = vi.fn();
    render(
      <ProximityInteractCard
        target={{ kind: 'hero', distanceM: 3.1 }}
        heroDismissed={false}
        onDismissHero={vi.fn()}
        onInspectPoster={vi.fn()}
        onInspect3D={vi.fn()}
        onInspectHero={onHero}
      />
    );

    expect(screen.getByText(JOSEPH_PLATEAU_PROFILE.fullName)).toBeInTheDocument();
    expect(screen.getAllByText(/Phenakistoscope/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Animasi Konvensional/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Biografi Lengkap/i }));
    expect(onHero).toHaveBeenCalledTimes(1);
  });

  it('allows seamless switching between PosterInspectModal and Inspect3DModal', () => {
    const pose = { position: [-18, 1.6, -4.4] as [number, number, number], yaw: Math.PI / 2, pitch: 0 };
    useExhibitionStore.getState().openPoster(BOOTH.id, pose);

    const { rerender } = render(
      <>
        <PosterInspectModal />
        <Inspect3DModal />
      </>
    );

    fireEvent.click(screen.getByRole('button', { name: /Lihat Karya 3D/i }));
    expect(useExhibitionStore.getState().activeModal).toBe('inspect3d');
    expect(useExhibitionStore.getState().cameraReturnPose).toEqual(pose);

    rerender(
      <>
        <PosterInspectModal />
        <Inspect3DModal />
      </>
    );

    fireEvent.click(screen.getByRole('button', { name: /Lihat Poster/i }));
    expect(useExhibitionStore.getState().activeModal).toBe('poster');
    expect(useExhibitionStore.getState().cameraReturnPose).toEqual(pose);
  });

  it('renders full Joseph Plateau biography and conventional animation principles in Hero Inspect3DModal', () => {
    useExhibitionStore
      .getState()
      .openHeroInspect({ position: [0, 1.6, 11.2], yaw: Math.PI, pitch: 0 });
    expect(useExhibitionStore.getState().selectedBoothId).toBe(HERO_EXHIBIT_ID);

    render(<Inspect3DModal />);

    expect(screen.getByText(JOSEPH_PLATEAU_PROFILE.fullName)).toBeInTheDocument();
    expect(screen.getByText(/Persistensi Penglihatan/i)).toBeInTheDocument();
    expect(screen.getByText(/Celah Radial Pencegah Motion Blur/i)).toBeInTheDocument();
    expect(screen.getByText('Zoetrope')).toBeInTheDocument();
  });

  it('does not offer booth actions from across the hall', () => {
    const far = findFacingProximityTarget(
      { position: [-16.0, 1.6, -4.4], yaw: Math.PI / 2 },
      [BOOTH],
      new Map([[0, ANCHOR_0]])
    );
    expect(far).toBeNull();
  });

  it('only lets a tap open booth details when the visitor is near', () => {
    const anchors = new Map([[0, ANCHOR_0]]);
    const tap = { kind: 'booth', boothId: BOOTH.id, target: 'model' } as const;
    expect(isInspectIntentInRange(tap, [-18.0, 1.6, -4.4], [BOOTH], anchors)).toBe(true);
    expect(isInspectIntentInRange(tap, [-12.0, 1.6, -4.4], [BOOTH], anchors)).toBe(false);
    expect(
      isInspectIntentInRange({ ...tap, boothId: 'unknown' }, [-18.0, 1.6, -4.4], [BOOTH], anchors)
    ).toBe(false);
  });

  it('only lets a tap open the hero biography when the visitor is near the statue', () => {
    const hero = { kind: 'hero' } as const;
    expect(isInspectIntentInRange(hero, [0, 1.6, 11.2], [], new Map())).toBe(true);
    expect(isInspectIntentInRange(hero, [0, 1.6, 2], [], new Map())).toBe(false);
  });
});

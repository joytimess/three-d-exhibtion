import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoothWithCategory } from '@/types/database';
import { useExhibitionStore } from '@/stores/exhibitionStore';

vi.mock('next/dynamic', () => ({
  default: () => {
    return function MockDynamicInspect3DCanvas(props: Record<string, unknown>) {
      return (
        <div
          data-testid="mock-inspect-3d-canvas"
          data-rpm={String(props.rpm ?? '')}
          data-playing={String(props.isPlaying ?? '')}
          data-url={String(props.modelUrl ?? '')}
        />
      );
    };
  },
}));

import { Inspect3DModal } from '@/components/exhibition/Inspect3DModal';
import { PosterInspectModal } from '@/components/exhibition/PosterInspectModal';

const SAMPLE_BOOTH: BoothWithCategory = {
  id: 'booth-zoetrope',
  owner_id: 'user-1',
  title: 'Zoetrope Victorian',
  description: 'Silinder animasi optik abad ke-19 dengan celah pandang.',
  category_id: 'cat-2',
  category: { id: 'cat-2', slug: 'zoetrope', name: 'Zoetrope' },
  model_url: 'https://example.com/zoetrope.glb',
  poster_url: 'https://example.com/zoetrope-poster.webp',
  interaction_type: 'axis_spin',
  spin_axis: 'y',
  default_rpm: 30,
  max_rpm: 120,
  status: 'published',
  slot_index: 0,
  created_at: '2026-12-04T00:00:00Z',
  updated_at: '2026-12-04T00:00:00Z',
};

const RETURN_POSE = {
  position: [0.5, 1.6, -3] as [number, number, number],
  yaw: 0.25,
  pitch: 0,
};

describe('Task 7: PosterInspectModal & Inspect3DModal', () => {
  beforeEach(() => {
    useExhibitionStore.setState({
      booths: [SAMPLE_BOOTH],
      segmentCount: 1,
      cameraSegment: 0,
      activeModal: 'none',
      selectedBoothId: null,
      inspectRpm: 0,
      isPlaying: false,
      cameraReturnPose: null,
    });
  });

  describe('PosterInspectModal', () => {
    it('renders nothing when activeModal is not poster', () => {
      const { container } = render(<PosterInspectModal />);
      expect(container.innerHTML).toBe('');
    });

    it('renders full poster image, title, description and closes inspection on Tutup click', () => {
      useExhibitionStore.getState().openPoster(SAMPLE_BOOTH.id, RETURN_POSE);
      render(<PosterInspectModal />);

      const img = screen.getByRole('img', { name: SAMPLE_BOOTH.title });
      expect(img).toHaveAttribute('src', SAMPLE_BOOTH.poster_url);
      expect(screen.getByText(SAMPLE_BOOTH.title)).toBeInTheDocument();
      expect(screen.getByText(SAMPLE_BOOTH.description!)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Tutup/i }));
      expect(useExhibitionStore.getState().activeModal).toBe('none');
      expect(useExhibitionStore.getState().cameraReturnPose).toEqual(RETURN_POSE);
    });
  });

  describe('Inspect3DModal', () => {
    it('renders nothing when activeModal is not inspect3d', () => {
      const { container } = render(<Inspect3DModal />);
      expect(container.innerHTML).toBe('');
    });

    it('controls Play/Pause and RPM slider (0 to max_rpm) and closes cleanly', () => {
      useExhibitionStore.getState().openInspect3D(SAMPLE_BOOTH.id, RETURN_POSE);
      render(<Inspect3DModal />);

      const slider = screen.getByRole('slider', { name: /RPM/i });
      expect(slider).toHaveAttribute('min', '0');
      expect(slider).toHaveAttribute('max', String(SAMPLE_BOOTH.max_rpm));
      expect(useExhibitionStore.getState().inspectRpm).toBe(30);
      expect(useExhibitionStore.getState().isPlaying).toBe(true);

      fireEvent.change(slider, { target: { value: '0' } });
      expect(useExhibitionStore.getState().inspectRpm).toBe(0);

      fireEvent.change(slider, { target: { value: '60' } });
      expect(useExhibitionStore.getState().inspectRpm).toBe(60);

      const toggleBtn = screen.getByRole('button', { name: /Pause|Play/i });
      fireEvent.click(toggleBtn);
      expect(useExhibitionStore.getState().isPlaying).toBe(false);

      fireEvent.click(screen.getByRole('button', { name: /Tutup/i }));
      expect(useExhibitionStore.getState().activeModal).toBe('none');
      expect(useExhibitionStore.getState().cameraReturnPose).toEqual(RETURN_POSE);
    });
  });
});

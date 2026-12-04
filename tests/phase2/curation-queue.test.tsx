import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Booth } from '@/types/database';

vi.mock('next/dynamic', () => ({
  default: () => {
    return function MockDynamicPreview() {
      return <div data-testid="mock-curation-3d-preview" />;
    };
  },
}));

import { CurationQueue } from '@/components/admin/CurationQueue';

const PENDING_BOOTH: Booth = {
  id: 'booth-pending-1',
  owner_id: 'exhibitor-1',
  title: 'Praxinoscope Mini',
  description: 'Model praxinoscope cermin 12 sisi',
  category: 'Optical Toy',
  model_url: 'https://example.com/praxinoscope.glb',
  poster_url: 'https://example.com/praxinoscope.webp',
  interaction_type: 'axis_spin',
  spin_axis: 'y',
  default_rpm: 40,
  max_rpm: 120,
  status: 'pending_review',
  rejection_reason: null,
  slot_index: null,
  created_at: '2026-12-04T00:00:00Z',
  updated_at: '2026-12-04T00:00:00Z',
};

describe('Task 9: Admin CurationQueue', () => {
  it('calls onApprove(booth.id) and removes booth from pending queue', async () => {
    const onApprove = vi.fn().mockResolvedValue(0);
    const onReject = vi.fn().mockResolvedValue(undefined);

    render(
      <CurationQueue
        initialBooths={[PENDING_BOOTH]}
        onApprove={onApprove}
        onReject={onReject}
      />
    );

    expect(screen.getByText(PENDING_BOOTH.title)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Approve/i }));

    await waitFor(() => {
      expect(onApprove).toHaveBeenCalledWith(PENDING_BOOTH.id, undefined);
      expect(screen.queryByText(PENDING_BOOTH.title)).not.toBeInTheDocument();
    });
  });

  it('requires a non-empty reason before rejecting and calls onReject with the reason', async () => {
    const onApprove = vi.fn().mockResolvedValue(0);
    const onReject = vi.fn().mockResolvedValue(undefined);

    render(
      <CurationQueue
        initialBooths={[PENDING_BOOTH]}
        onApprove={onApprove}
        onReject={onReject}
      />
    );

    // Click Reject without reason
    fireEvent.click(screen.getByRole('button', { name: /Reject/i }));
    expect(onReject).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/alasan/i);

    // Fill reason and click Reject again
    const reasonInput = screen.getByLabelText(/Alasan Penolakan/i);
    fireEvent.change(reasonInput, {
      target: { value: 'Melebihi budget material' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Reject/i }));

    await waitFor(() => {
      expect(onReject).toHaveBeenCalledWith(
        PENDING_BOOTH.id,
        'Melebihi budget material'
      );
      expect(screen.queryByText(PENDING_BOOTH.title)).not.toBeInTheDocument();
    });
  });
});

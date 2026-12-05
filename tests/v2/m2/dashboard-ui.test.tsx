import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { BoothWithCategory, Category } from '@/types/database';

const { mockRefresh } = vi.hoisted(() => ({
  mockRefresh: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: mockRefresh, push: vi.fn() }),
}));

import { toast } from 'react-toastify';
import { ToastHost } from '@/components/ui/ToastHost';
import { DashboardWorkspace } from '@/components/dashboard/DashboardWorkspace';

const CATEGORIES: Category[] = [
  { id: 'cat-1', slug: 'thaumatrope', name: 'Thaumatrope', sort_order: 1, created_at: '2026-01-01T00:00:00Z' },
  { id: 'cat-2', slug: 'zoetrope', name: 'Zoetrope', sort_order: 2, created_at: '2026-01-01T00:00:00Z' },
];

const draftA: BoothWithCategory = {
  id: 'a',
  owner_id: 'admin-1',
  title: 'Karya A',
  description: 'Deskripsi lengkap untuk Karya A di galeri pra-sinema.',
  category_id: 'cat-1',
  category: { id: 'cat-1', slug: 'thaumatrope', name: 'Thaumatrope' },
  model_url: 'https://example.com/models/a/a.glb',
  poster_url: 'https://example.com/posters/a/a.webp',
  interaction_type: 'static',
  spin_axis: null,
  default_rpm: 0,
  max_rpm: 120,
  status: 'draft',
  slot_index: 0,
  created_at: '2026-12-05T00:00:00Z',
  updated_at: '2026-12-05T00:00:00Z',
};

const pubB: BoothWithCategory = {
  ...draftA,
  id: 'b',
  title: 'Karya B',
  category_id: 'cat-2',
  category: { id: 'cat-2', slug: 'zoetrope', name: 'Zoetrope' },
  status: 'published',
  slot_index: 1,
};

describe('DashboardWorkspace UI', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    mockRefresh.mockReset();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    toast.dismiss();
  });

  it('renders 4 counters with slot capacity', () => {
    render(
      <DashboardWorkspace
        initialBooths={[draftA, pubB]}
        categories={CATEGORIES}
        adminName="Kurator"
      />
    );
    expect(screen.getByText('Slot Terpakai').closest('div')).toHaveTextContent('2 / 32');
    expect(screen.getByText('Total Karya').closest('div')).toHaveTextContent('2');
    expect(screen.getByTestId('counter-published')).toHaveTextContent('1');
    expect(screen.getByTestId('counter-draft')).toHaveTextContent('1');
  });

  it('toggle Draft->Tayang updates counters immediately and calls PATCH', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ booth: { ...draftA, status: 'published' } }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    render(
      <DashboardWorkspace
        initialBooths={[draftA, pubB]}
        categories={CATEGORIES}
        adminName="Kurator"
      />
    );

    await user.click(screen.getByRole('button', { name: /Detail Karya A/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('switch'));

    // Going live asks for confirmation first; nothing is sent until confirmed.
    const confirm = screen.getByRole('alertdialog');
    expect(fetchMock).not.toHaveBeenCalled();
    await user.click(within(confirm).getByRole('button', { name: 'Ya, Tayangkan' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/booths/a',
        expect.objectContaining({ method: 'PATCH' })
      );
      expect(screen.getByTestId('counter-published')).toHaveTextContent('2');
    });
  });

  it('cancelling the publish confirmation keeps the work as draft', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    render(
      <DashboardWorkspace
        initialBooths={[draftA, pubB]}
        categories={CATEGORIES}
        adminName="Kurator"
      />
    );

    await user.click(screen.getByRole('button', { name: /Detail Karya A/i }));
    await user.click(within(screen.getByRole('dialog')).getByRole('switch'));
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Batal' })
    );

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByTestId('counter-published')).toHaveTextContent('1');
  });

  it('failed toggle reverts and shows an error toast', async () => {
    const user = userEvent.setup();
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ error: 'Gagal menyimpan status.' }),
    }) as unknown as typeof fetch;

    render(
      <>
        <DashboardWorkspace
          initialBooths={[draftA, pubB]}
          categories={CATEGORIES}
          adminName="Kurator"
        />
        <ToastHost />
      </>
    );

    await user.click(screen.getByRole('button', { name: /Detail Karya A/i }));
    await user.click(within(screen.getByRole('dialog')).getByRole('switch'));
    await user.click(screen.getByRole('button', { name: 'Ya, Tayangkan' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Gagal menyimpan status.');
      expect(screen.getByTestId('counter-published')).toHaveTextContent('1');
    });
  });

  it('filters by category select and renders Lihat di 3D only for published', async () => {
    const user = userEvent.setup();
    render(
      <DashboardWorkspace
        initialBooths={[draftA, pubB]}
        categories={CATEGORIES}
        adminName="Kurator"
      />
    );

    // Open draft first -> no Lihat di 3D link
    await user.click(screen.getByRole('button', { name: /Detail Karya A/i }));
    expect(within(screen.getByRole('dialog')).queryByRole('link', { name: 'Lihat di 3D' })).toBeNull();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // Filter by Zoetrope
    await user.selectOptions(screen.getByLabelText('Filter Kategori'), 'cat-2');
    expect(screen.queryByRole('button', { name: /Detail Karya A/i })).toBeNull();
    await user.click(screen.getByRole('button', { name: /Detail Karya B/i }));
    expect(within(screen.getByRole('dialog')).getByRole('link', { name: 'Lihat di 3D' })).toHaveAttribute(
      'href',
      '/exhibition?booth=b'
    );
  });

  it('lists an "Aksi" column with a Detail button per row', () => {
    render(
      <DashboardWorkspace
        initialBooths={[draftA, pubB]}
        categories={CATEGORIES}
        adminName="Kurator"
      />
    );
    expect(screen.getByText('Aksi')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Detail Karya/ })).toHaveLength(2);
  });
});

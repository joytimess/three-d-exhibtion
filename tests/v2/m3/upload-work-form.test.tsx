import React from 'react';
import * as THREE from 'three';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { BoothWithCategory, Category } from '@/types/database';

const { mockPush, mockRefresh, mockUploadBoothAssets, mockRollbackClientUploads, mockParseAsync } =
  vi.hoisted(() => ({
    mockPush: vi.fn(),
    mockRefresh: vi.fn(),
    mockUploadBoothAssets: vi.fn(),
    mockRollbackClientUploads: vi.fn(),
    mockParseAsync: vi.fn(),
  }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
}));

vi.mock('next/dynamic', () => ({
  default: () =>
    function MockInspect3DCanvas(props: Record<string, unknown>) {
      return <div data-testid="mock-3d-preview" data-url={String(props.modelUrl ?? '')} />;
    },
}));

vi.mock('@/lib/supabase/booths', async () => {
  const actual = await vi.importActual<typeof import('@/lib/supabase/booths')>(
    '@/lib/supabase/booths'
  );
  return {
    ...actual,
    uploadBoothAssets: (...args: unknown[]) => mockUploadBoothAssets(...args),
    rollbackClientUploads: (...args: unknown[]) => mockRollbackClientUploads(...args),
  };
});

vi.mock('@/lib/three/gltfLoader', () => ({
  createConfiguredGltfLoader: () => ({
    loader: {
      parseAsync: (...args: unknown[]) => mockParseAsync(...args),
    },
    dispose: vi.fn(),
  }),
}));

import { UploadWorkForm } from '@/components/dashboard/upload/UploadWorkForm';

const CATEGORIES: Category[] = [
  { id: 'cat-1', slug: 'thaumatrope', name: 'Thaumatrope', sort_order: 1, created_at: '2026-01-01T00:00:00Z' },
  { id: 'cat-2', slug: 'zoetrope', name: 'Zoetrope', sort_order: 2, created_at: '2026-01-01T00:00:00Z' },
];

const VALID_GLB_BYTES = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0]);
const VALID_PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

function makeFullBooths(count: number): BoothWithCategory[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `b-${i}`,
    owner_id: 'admin-1',
    title: `Karya ${i + 1}`,
    description: 'Deskripsi panjang karya pameran pra-sinema yang valid.',
    category_id: 'cat-1',
    category: { id: 'cat-1', slug: 'thaumatrope', name: 'Thaumatrope' },
    model_url: `https://example.com/models/a/${i}.glb`,
    poster_url: `https://example.com/posters/a/${i}.webp`,
    interaction_type: 'static',
    spin_axis: null,
    default_rpm: 0,
    max_rpm: 120,
    status: 'published',
    slot_index: i,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  }));
}

describe('UploadWorkForm (M3.3)', () => {
  const originalFetch = globalThis.fetch;
  const origCreateUrl = URL.createObjectURL;
  const origRevokeUrl = URL.revokeObjectURL;

  beforeEach(() => {
    mockPush.mockReset();
    mockRefresh.mockReset();
    mockUploadBoothAssets.mockReset();
    mockRollbackClientUploads.mockReset();
    mockParseAsync.mockReset();
    mockParseAsync.mockImplementation(async () => {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)));
      return { scene: group };
    });
    URL.createObjectURL = vi.fn(() => 'blob:mock-preview');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    URL.createObjectURL = origCreateUrl;
    URL.revokeObjectURL = origRevokeUrl;
  });

  it('empty submit shows all required errors and uploads nothing', async () => {
    const user = userEvent.setup();
    render(<UploadWorkForm adminId="admin-1" categories={CATEGORIES} booths={[]} />);

    await user.click(screen.getByRole('button', { name: 'Simpan sebagai Draft' }));
    expect(screen.getByText('Judul wajib diisi (3–120 karakter).')).toBeInTheDocument();
    expect(screen.getByText('Deskripsi wajib diisi (20–1500 karakter).')).toBeInTheDocument();
    expect(screen.getByText('Pilih kategori yang valid.')).toBeInTheDocument();
    expect(screen.getByText('Model .glb wajib diunggah.')).toBeInTheDocument();
    expect(screen.getByText('Poster wajib diunggah.')).toBeInTheDocument();
    expect(mockUploadBoothAssets).not.toHaveBeenCalled();
  });

  it('rejects 9 MB .glb inline before upload', async () => {
    render(<UploadWorkForm adminId="admin-1" categories={CATEGORIES} booths={[]} />);
    const oversized = new File([VALID_GLB_BYTES], 'huge.glb', { type: 'model/gltf-binary' });
    Object.defineProperty(oversized, 'size', { value: 9 * 1024 * 1024 });

    fireEvent.drop(screen.getByRole('button', { name: /Model 3D/i }), {
      dataTransfer: { files: [oversized] },
    });

    await waitFor(() => {
      expect(
        screen.getByText(/Ukuran file \.glb melebihi batas maksimal 8 MB/i)
      ).toBeInTheDocument();
    });
  });

  it('switch changes submit label and payload status', async () => {
    const user = userEvent.setup();
    mockUploadBoothAssets.mockResolvedValue({
      modelPath: 'models/admin-1/m1.glb',
      posterPath: 'posters/admin-1/p1.png',
      modelUrl: 'https://example.com/models/admin-1/m1.glb',
      posterUrl: 'https://example.com/posters/admin-1/p1.png',
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ booth: { id: 'created-99' } }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    render(<UploadWorkForm adminId="admin-1" categories={CATEGORIES} booths={[]} />);

    await user.type(screen.getByLabelText(/Judul Karya/i), 'Zoetrope Kuda Berlari');
    await user.type(
      screen.getByLabelText(/Deskripsi/i),
      'Silinder animasi optik abad ke-19 dengan celah pandang melingkar.'
    );
    await user.selectOptions(screen.getByLabelText(/Kategori/i), 'cat-2');

    const glb = new File([VALID_GLB_BYTES], 'z.glb', { type: 'model/gltf-binary' });
    const png = new File([VALID_PNG_BYTES], 'z.png', { type: 'image/png' });
    fireEvent.drop(screen.getByRole('button', { name: /Model 3D/i }), {
      dataTransfer: { files: [glb] },
    });
    fireEvent.drop(screen.getByRole('button', { name: /Poster Edukatif/i }), {
      dataTransfer: { files: [png] },
    });

    await waitFor(() => {
      expect(screen.getByTestId('mock-3d-preview')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('switch'));
    await user.click(screen.getByRole('button', { name: 'Ya, Tayangkan' }));
    const submitBtn = screen.getByRole('button', { name: 'Simpan & Tayangkan' });
    await user.click(submitBtn);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/booths',
        expect.objectContaining({ method: 'POST' })
      );
      const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body as string);
      expect(sentBody.status).toBe('published');
      expect(mockPush).toHaveBeenCalledWith('/dashboard?created=created-99');
    });
  });

  it('renders 409 slot error under Slot field and rolls back on network throw', async () => {
    const user = userEvent.setup();
    mockUploadBoothAssets.mockResolvedValue({
      modelPath: 'models/admin-1/m1.glb',
      posterPath: 'posters/admin-1/p1.png',
      modelUrl: 'https://example.com/m.glb',
      posterUrl: 'https://example.com/p.png',
    });

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({ errors: { slot_index: 'Slot ini sudah dipakai karya lain.' } }),
    }) as unknown as typeof fetch;

    render(<UploadWorkForm adminId="admin-1" categories={CATEGORIES} booths={[]} />);
    await user.type(screen.getByLabelText(/Judul Karya/i), 'Zoetrope Kuda Berlari');
    await user.type(
      screen.getByLabelText(/Deskripsi/i),
      'Silinder animasi optik abad ke-19 dengan celah pandang melingkar.'
    );
    await user.selectOptions(screen.getByLabelText(/Kategori/i), 'cat-2');
    fireEvent.drop(screen.getByRole('button', { name: /Model 3D/i }), {
      dataTransfer: { files: [new File([VALID_GLB_BYTES], 'z.glb')] },
    });
    fireEvent.drop(screen.getByRole('button', { name: /Poster Edukatif/i }), {
      dataTransfer: { files: [new File([VALID_PNG_BYTES], 'z.png')] },
    });
    await waitFor(() => expect(screen.getByTestId('mock-3d-preview')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Simpan sebagai Draft' }));
    await waitFor(() => {
      expect(screen.getByText('Slot ini sudah dipakai karya lain.')).toBeInTheDocument();
    });

    // Now test network error -> client rollback called
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
    await user.click(screen.getByRole('button', { name: 'Simpan sebagai Draft' }));
    await waitFor(() => {
      expect(mockRollbackClientUploads).toHaveBeenCalledWith([
        'models/admin-1/m1.glb',
        'posters/admin-1/p1.png',
      ]);
    });
  });

  it('disables submit and shows warning banner when all 32 slots are used', () => {
    render(
      <UploadWorkForm
        adminId="admin-1"
        categories={CATEGORIES}
        booths={makeFullBooths(32)}
      />
    );
    expect(
      screen.getByText('Semua 32 slot terpakai. Hapus atau pindahkan karya terlebih dahulu.')
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Simpan sebagai Draft' })).toBeDisabled();
  });
});

import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

import { AddAdminModal } from '@/components/dashboard/AddAdminModal';
import { ToastHost } from '@/components/ui/ToastHost';
import { DashboardWorkspace } from '@/components/dashboard/DashboardWorkspace';

async function fillForm(user: ReturnType<typeof userEvent.setup>, confirm = 'rahasia123') {
  await user.type(screen.getByLabelText('Nama Tampilan'), 'Kurator Baru');
  await user.type(screen.getByLabelText('Email'), 'baru@museum.id');
  await user.type(screen.getByLabelText('Kata Sandi'), 'rahasia123');
  await user.type(screen.getByLabelText('Konfirmasi Kata Sandi'), confirm);
}

describe('AddAdminModal', () => {
  it('calls onConfirm with normalized input and no confirmation field', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn().mockResolvedValue({ ok: true });
    render(<AddAdminModal onConfirm={onConfirm} onClose={vi.fn()} />);
    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Buat Akun Admin' }));
    expect(onConfirm).toHaveBeenCalledWith({
      displayName: 'Kurator Baru',
      email: 'baru@museum.id',
      password: 'rahasia123',
    });
  });

  it('blocks submit when the confirmation differs', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<AddAdminModal onConfirm={onConfirm} onClose={vi.fn()} />);
    await fillForm(user, 'berbeda999');
    await user.click(screen.getByRole('button', { name: 'Buat Akun Admin' }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByText('Konfirmasi kata sandi tidak sama.')).toBeInTheDocument();
  });

  it('shows server errors on the matching field', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn().mockResolvedValue({
      ok: false,
      error: 'Email sudah terdaftar.',
      fields: { email: 'Email sudah terdaftar.' },
    });
    render(<AddAdminModal onConfirm={onConfirm} onClose={vi.fn()} />);
    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Buat Akun Admin' }));
    await waitFor(() =>
      expect(screen.getAllByText('Email sudah terdaftar.').length).toBeGreaterThan(0)
    );
  });

  it('closes on Escape and toggles password visibility with an icon button', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<AddAdminModal onConfirm={vi.fn()} onClose={onClose} />);
    const password = screen.getByLabelText('Kata Sandi');
    expect(password).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Tampilkan kata sandi' }));
    expect(password).toHaveAttribute('type', 'text');
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });
});

describe('DashboardWorkspace "Tambah Admin" menu', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is hidden for a regular admin', () => {
    render(<DashboardWorkspace initialBooths={[]} categories={[]} adminName="Admin" />);
    expect(screen.queryByRole('button', { name: /Tambah Admin/ })).toBeNull();
  });

  it('opens the modal for the superadmin and posts to /api/admins', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ admin: { id: '1' } }), { status: 201 })
    );
    vi.stubGlobal('fetch', fetchMock);
    render(
      <>
        <DashboardWorkspace initialBooths={[]} categories={[]} adminName="Super" isSuperadmin />
        <ToastHost />
      </>
    );
    await user.click(screen.getByRole('button', { name: /Tambah Admin/ }));
    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Buat Akun Admin' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/admins', expect.objectContaining({ method: 'POST' })));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByText(/berhasil dibuat/)).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

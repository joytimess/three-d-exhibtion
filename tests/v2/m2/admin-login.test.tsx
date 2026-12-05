import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { grepTree } from '../helpers/grepTree';

const { mockReplace, mockRefresh, mockSearchParams, mockSignIn, mockSignOut, mockGetAdminSession } =
  vi.hoisted(() => ({
    mockReplace: vi.fn(),
    mockRefresh: vi.fn(),
    mockSearchParams: { current: new URLSearchParams() },
    mockSignIn: vi.fn(),
    mockSignOut: vi.fn(),
    mockGetAdminSession: vi.fn(),
  }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace, refresh: mockRefresh }),
  useSearchParams: () => mockSearchParams.current,
}));

vi.mock('@/lib/supabase/client', () => ({
  createBrowserSupabaseClient: () => ({
    auth: {
      signInWithPassword: mockSignIn,
      signOut: mockSignOut,
    },
  }),
}));

vi.mock('@/lib/auth/admin', () => ({
  getAdminSession: (...args: unknown[]) => mockGetAdminSession(...args),
}));

import LoginPage from '@/app/login/page';

describe('Admin-only /login page', () => {
  beforeEach(() => {
    mockReplace.mockReset();
    mockRefresh.mockReset();
    mockSignIn.mockReset();
    mockSignOut.mockReset();
    mockGetAdminSession.mockReset();
    mockSearchParams.current = new URLSearchParams();
  });

  it('has no signup affordance and no Supabase copy', () => {
    render(<LoginPage />);
    expect(screen.getByRole('heading', { name: 'Masuk Admin Pameran' })).toBeInTheDocument();
    expect(screen.getByText('Khusus kurator dan pengelola pameran.')).toBeInTheDocument();
    expect(screen.queryByText(/daftar/i)).toBeNull();
    expect(screen.queryByText(/supabase/i)).toBeNull();
  });

  it('toggles password visibility', async () => {
    const user = userEvent.setup();
    render(<LoginPage />);
    const input = screen.getByLabelText('Kata Sandi');
    expect(input).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Tampilkan kata sandi' }));
    expect(input).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: 'Sembunyikan kata sandi' }));
    expect(input).toHaveAttribute('type', 'password');
  });

  it('maps invalid credentials to Indonesian banner at top', async () => {
    const user = userEvent.setup();
    mockSignIn.mockResolvedValue({
      data: { user: null },
      error: { message: 'Invalid login credentials' },
    });
    render(<LoginPage />);
    await user.type(screen.getByLabelText('Email'), 'admin@museum.id');
    await user.type(screen.getByLabelText('Kata Sandi'), 'wrongpass');
    await user.click(screen.getByRole('button', { name: 'Masuk' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Email atau kata sandi salah.');
    });
  });

  it('signs out non-admin and shows forbidden banner', async () => {
    const user = userEvent.setup();
    mockSignIn.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    mockGetAdminSession.mockResolvedValue({ status: 'forbidden', userId: 'u1' });
    mockSignOut.mockResolvedValue({ error: null });

    render(<LoginPage />);
    await user.type(screen.getByLabelText('Email'), 'guest@museum.id');
    await user.type(screen.getByLabelText('Kata Sandi'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Masuk' }));

    await waitFor(() => {
      expect(mockSignOut).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('alert')).toHaveTextContent('Akun ini tidak memiliki akses Admin.');
    });
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('redirects admin to /dashboard by default and honors safe next param', async () => {
    const user = userEvent.setup();
    mockSignIn.mockResolvedValue({ data: { user: { id: 'a1' } }, error: null });
    mockGetAdminSession.mockResolvedValue({ status: 'admin', userId: 'a1', displayName: 'Kurator' });

    const { unmount } = render(<LoginPage />);
    await user.type(screen.getByLabelText('Email'), 'admin@museum.id');
    await user.type(screen.getByLabelText('Kata Sandi'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Masuk' }));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/dashboard');
      expect(mockRefresh).toHaveBeenCalledTimes(1);
    });
    unmount();

    mockReplace.mockReset();
    mockSearchParams.current = new URLSearchParams('next=/dashboard/upload');
    render(<LoginPage />);
    await user.type(screen.getByLabelText('Email'), 'admin@museum.id');
    await user.type(screen.getByLabelText('Kata Sandi'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Masuk' }));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/dashboard/upload');
    });
  });

  it('shows auth_required context banner', () => {
    mockSearchParams.current = new URLSearchParams('reason=auth_required');
    render(<LoginPage />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Masuk sebagai Admin untuk membuka Dashboard.'
    );
  });

  it('no user-visible "Supabase" copy anywhere in src/app or src/components', () => {
    expect(grepTree('src/app', />[^<]*Supabase[^<]*</)).toEqual([]);
    expect(grepTree('src/components', />[^<]*Supabase[^<]*</)).toEqual([]);
  });
});

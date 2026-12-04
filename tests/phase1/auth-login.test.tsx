import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

const signInWithPasswordMock = vi.fn();
const signUpMock = vi.fn();
const pushMock = vi.fn();
const refreshMock = vi.fn();

vi.mock('@/lib/supabase/client', () => ({
  createBrowserSupabaseClient: () => ({
    auth: {
      signInWithPassword: signInWithPasswordMock,
      signUp: signUpMock,
    },
  }),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: pushMock,
    refresh: refreshMock,
  }),
}));

import LoginPage from '@/app/login/page';

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('submits email and password to signInWithPassword and displays error on failure', async () => {
    signInWithPasswordMock.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: 'Invalid login credentials' },
    });

    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: 'exhibitor@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'wrongpass' },
    });
    fireEvent.click(screen.getByRole('button', { name: /masuk/i }));

    await waitFor(() => {
      expect(signInWithPasswordMock).toHaveBeenCalledWith({
        email: 'exhibitor@example.com',
        password: 'wrongpass',
      });
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Invalid login credentials'
    );
  });

  it('switches to sign-up mode and passes display_name in options.data', async () => {
    signUpMock.mockResolvedValueOnce({
      data: { user: { id: 'u-1' }, session: null },
      error: null,
    });

    render(<LoginPage />);

    fireEvent.click(screen.getByRole('button', { name: /daftar akun baru/i }));

    fireEvent.change(screen.getByLabelText(/nama tampilan/i), {
      target: { value: 'Raka Studio' },
    });
    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: 'raka@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'secret1234' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^daftar$/i }));

    await waitFor(() => {
      expect(signUpMock).toHaveBeenCalledWith({
        email: 'raka@example.com',
        password: 'secret1234',
        options: {
          data: {
            display_name: 'Raka Studio',
          },
        },
      });
    });
  });
});

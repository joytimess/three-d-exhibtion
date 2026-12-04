import { describe, it, expect, vi, beforeEach } from 'vitest';

const exchangeCodeForSessionMock = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: async () => ({
    auth: {
      exchangeCodeForSession: exchangeCodeForSessionMock,
    },
  }),
}));

import { GET } from '@/app/auth/callback/route';
import { getSafeRedirectPath } from '@/lib/supabase/redirect';

describe('auth callback route', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('blocks protocol-relative, backslash, and external URLs in getSafeRedirectPath', () => {
    expect(getSafeRedirectPath('/dashboard/upload')).toBe('/dashboard/upload');
    expect(getSafeRedirectPath('//evil.com')).toBe('/exhibition');
    expect(getSafeRedirectPath('/\\evil.com')).toBe('/exhibition');
    expect(getSafeRedirectPath('https://evil.com')).toBe('/exhibition');
    expect(getSafeRedirectPath(null)).toBe('/exhibition');
  });

  it('exchanges valid code and redirects to safe next path', async () => {
    exchangeCodeForSessionMock.mockResolvedValueOnce({ error: null });

    const response = await GET(
      new Request('https://expo.example.com/auth/callback?code=abc&next=/dashboard/upload')
    );

    expect(exchangeCodeForSessionMock).toHaveBeenCalledWith('abc');
    expect(response.headers.get('location')).toBe(
      'https://expo.example.com/dashboard/upload'
    );
  });

  it('redirects to /login?error=auth_callback_failed when code exchange fails', async () => {
    exchangeCodeForSessionMock.mockResolvedValueOnce({
      error: { message: 'expired' },
    });

    const response = await GET(
      new Request('https://expo.example.com/auth/callback?code=bad')
    );

    expect(response.headers.get('location')).toBe(
      'https://expo.example.com/login?error=auth_callback_failed'
    );
  });
});

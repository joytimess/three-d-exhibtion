import { describe, it, expect, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getAdminSession } from '@/lib/auth/admin';
import type { Database } from '@/types/database';

function mockClient(opts: {
  user: { id: string; email?: string } | null;
  profile?: { role: string; display_name: string } | null;
  profileError?: { message: string } | null;
}): SupabaseClient<Database> {
  return {
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: opts.user }, error: null }),
    },
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: opts.profile ?? null,
            error: opts.profileError ?? null,
          }),
        }),
      }),
    }),
  } as unknown as SupabaseClient<Database>;
}

describe('getAdminSession', () => {
  it('returns anonymous when no user is signed in', async () => {
    const res = await getAdminSession(mockClient({ user: null }));
    expect(res).toEqual({ status: 'anonymous' });
  });

  it('returns forbidden when user has no admin profile', async () => {
    const res = await getAdminSession(
      mockClient({ user: { id: 'u1' }, profile: null })
    );
    expect(res).toEqual({ status: 'forbidden', userId: 'u1' });
  });

  it('returns forbidden on profile query error', async () => {
    const res = await getAdminSession(
      mockClient({
        user: { id: 'u2' },
        profile: null,
        profileError: { message: 'rls error' },
      })
    );
    expect(res).toEqual({ status: 'forbidden', userId: 'u2' });
  });

  it('returns admin with displayName when profile role is admin', async () => {
    const res = await getAdminSession(
      mockClient({
        user: { id: 'admin-1', email: 'admin@museum.id' },
        profile: { role: 'admin', display_name: 'Kurator Utama' },
      })
    );
    expect(res).toEqual({
      status: 'admin',
      userId: 'admin-1',
      displayName: 'Kurator Utama',
      email: 'admin@museum.id',
    });
  });
});

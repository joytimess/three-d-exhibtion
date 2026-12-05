import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminAccount } from '@/lib/api/adminAccountsHandler';
import { isSuperadminEmail } from '@/lib/auth/superadmin';
import { validateAdminAccount } from '@/lib/validation/adminAccount';
import type { Database } from '@/types/database';

const ENV = { SUPERADMIN_EMAIL: 'Super@Museum.id' };
const BODY = JSON.stringify({
  displayName: 'Kurator Baru',
  email: 'Baru@museum.id',
  password: 'rahasia123',
});

function sessionClient(email: string | null, role: 'admin' | null = 'admin') {
  return {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: email ? { id: 'u1', email } : null },
        error: null,
      }),
    },
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({
            data: role ? { role, display_name: 'X' } : null,
            error: null,
          }),
        }),
      }),
    }),
  } as unknown as SupabaseClient<Database>;
}

function serviceClient(opts: {
  createError?: { message: string };
  profileError?: { message: string };
} = {}) {
  const createUser = vi.fn().mockResolvedValue(
    opts.createError
      ? { data: { user: null }, error: opts.createError }
      : { data: { user: { id: 'new-1' } }, error: null }
  );
  const deleteUser = vi.fn().mockResolvedValue({ error: null });
  const upsert = vi.fn().mockResolvedValue({ error: opts.profileError ?? null });
  const client = {
    auth: { admin: { createUser, deleteUser } },
    from: vi.fn().mockReturnValue({ upsert }),
  } as unknown as SupabaseClient<Database>;
  return { client, createUser, deleteUser, upsert };
}

describe('isSuperadminEmail', () => {
  it('matches case-insensitively and rejects empty config', () => {
    expect(isSuperadminEmail('super@museum.id', ENV)).toBe(true);
    expect(isSuperadminEmail('other@museum.id', ENV)).toBe(false);
    expect(isSuperadminEmail('super@museum.id', {})).toBe(false);
    expect(isSuperadminEmail(null, ENV)).toBe(false);
  });
});

describe('validateAdminAccount', () => {
  it('normalizes a valid payload', () => {
    const r = validateAdminAccount(JSON.parse(BODY));
    expect(r).toEqual({
      ok: true,
      value: { displayName: 'Kurator Baru', email: 'baru@museum.id', password: 'rahasia123' },
    });
  });

  it('reports every invalid field', () => {
    const r = validateAdminAccount({ displayName: 'a', email: 'x', password: '123' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(['displayName', 'email', 'password']);
  });
});

describe('createAdminAccount', () => {
  it('rejects anonymous callers with 401 and never builds the service client', async () => {
    const factory = vi.fn();
    const r = await createAdminAccount(sessionClient(null), factory, BODY, ENV);
    expect(r.status).toBe(401);
    expect(factory).not.toHaveBeenCalled();
  });

  it('rejects a regular admin with 403', async () => {
    const factory = vi.fn();
    const r = await createAdminAccount(sessionClient('other@museum.id'), factory, BODY, ENV);
    expect(r.status).toBe(403);
    expect(factory).not.toHaveBeenCalled();
  });

  it('returns 400 with field errors for bad input', async () => {
    const svc = serviceClient();
    const r = await createAdminAccount(
      sessionClient('super@museum.id'),
      () => svc.client,
      JSON.stringify({ displayName: '', email: 'bad', password: '1' }),
      ENV
    );
    expect(r.status).toBe(400);
    expect(svc.createUser).not.toHaveBeenCalled();
  });

  it('creates the auth user and an admin profile for the superadmin', async () => {
    const svc = serviceClient();
    const r = await createAdminAccount(sessionClient('super@museum.id'), () => svc.client, BODY, ENV);
    expect(r.status).toBe(201);
    expect(svc.createUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'baru@museum.id', email_confirm: true })
    );
    expect(svc.upsert).toHaveBeenCalledWith(
      { id: 'new-1', display_name: 'Kurator Baru', role: 'admin' },
      { onConflict: 'id' }
    );
  });

  it('maps a duplicate email to 409', async () => {
    const svc = serviceClient({
      createError: { message: 'A user with this email address has already been registered' },
    });
    const r = await createAdminAccount(sessionClient('super@museum.id'), () => svc.client, BODY, ENV);
    expect(r.status).toBe(409);
  });

  it('rolls the auth user back when the profile cannot be saved', async () => {
    const svc = serviceClient({ profileError: { message: 'boom' } });
    const r = await createAdminAccount(sessionClient('super@museum.id'), () => svc.client, BODY, ENV);
    expect(r.status).toBe(500);
    expect(svc.deleteUser).toHaveBeenCalledWith('new-1');
  });
});

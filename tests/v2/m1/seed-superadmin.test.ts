import { readFileSync } from 'node:fs';
import { describe, it, expect, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  readSeedConfig,
  seedSuperadmin,
} from '../../../scripts/lib/seedSuperadmin';
import type { Database } from '@/types/database';
import { grepTree } from '../helpers/grepTree';

interface FakeUser {
  id: string;
  email: string;
}

interface FakeProfile {
  id: string;
  display_name: string;
  role: 'admin';
}

function fakeAdmin(init: { users: FakeUser[]; profiles: FakeProfile[] }) {
  const users = [...init.users];
  const profiles = [...init.profiles];
  let seq = 1;

  const listUsers = vi.fn(
    async ({ page = 1, perPage = 200 }: { page?: number; perPage?: number }) => {
      const start = (page - 1) * perPage;
      const slice = users.slice(start, start + perPage);
      return { data: { users: slice }, error: null };
    }
  );

  const createUser = vi.fn(
    async (opts: { email: string; password: string; email_confirm?: boolean }) => {
      const user = { id: `user-${seq++}`, email: opts.email };
      users.push(user);
      return { data: { user }, error: null };
    }
  );

  const updateUserById = vi.fn();

  const client = {
    auth: {
      admin: {
        listUsers,
        createUser,
        updateUserById,
      },
    },
    from(table: string) {
      if (table !== 'profiles') {
        throw new Error(`Unexpected table: ${table}`);
      }
      return {
        select() {
          return {
            eq(_col: string, id: string) {
              return {
                async maybeSingle() {
                  const found = profiles.find((p) => p.id === id) ?? null;
                  return { data: found, error: null };
                },
              };
            },
          };
        },
        async upsert(row: FakeProfile) {
          const idx = profiles.findIndex((p) => p.id === row.id);
          if (idx >= 0) {
            profiles[idx] = { ...profiles[idx], ...row };
          } else {
            profiles.push(row);
          }
          return { data: row, error: null };
        },
      };
    },
  } as unknown as SupabaseClient<Database>;

  return { client, users, profiles, listUsers, createUser, updateUserById };
}

const cfg = {
  email: 'admin@museum.id',
  password: 'Password123!',
  displayName: 'Admin Kurator',
};

const fullEnv = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://demo.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'service-role-secret-key',
  SUPERADMIN_EMAIL: 'admin@museum.id',
  SUPERADMIN_PASSWORD: 'Password123!',
};

describe('seedSuperadmin', () => {
  it('creates user and admin profile on first run', async () => {
    const fake = fakeAdmin({ users: [], profiles: [] });
    const r = await seedSuperadmin(fake.client, cfg);
    expect(r.outcome).toBe('created');
    expect(fake.createUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: cfg.email, email_confirm: true })
    );
    expect(fake.profiles[0]).toMatchObject({ id: r.userId, role: 'admin' });
  });

  it('is idempotent on second run and never changes password', async () => {
    const fake = fakeAdmin({ users: [], profiles: [] });
    await seedSuperadmin(fake.client, cfg);
    const r2 = await seedSuperadmin(fake.client, cfg);
    expect(r2.outcome).toBe('unchanged');
    expect(fake.createUser).toHaveBeenCalledTimes(1);
    expect(fake.updateUserById).not.toHaveBeenCalled();
  });

  it('finds existing user case-insensitively on page 2', async () => {
    const users: FakeUser[] = Array.from({ length: 249 }, (_, i) => ({
      id: `u-${i}`,
      email: `user${i}@museum.id`,
    }));
    users.push({ id: 'target-admin', email: 'ADMIN@MUSEUM.ID' });

    const fake = fakeAdmin({
      users,
      profiles: [{ id: 'target-admin', display_name: 'Admin Kurator', role: 'admin' }],
    });

    const r = await seedSuperadmin(fake.client, cfg);
    expect(r).toEqual({ userId: 'target-admin', outcome: 'unchanged' });
    expect(fake.listUsers).toHaveBeenCalledTimes(2);
    expect(fake.createUser).not.toHaveBeenCalled();
  });

  it('promotes existing auth user without profile', async () => {
    const fake = fakeAdmin({
      users: [{ id: 'u-existing', email: 'admin@museum.id' }],
      profiles: [],
    });
    const r = await seedSuperadmin(fake.client, cfg);
    expect(r).toEqual({ userId: 'u-existing', outcome: 'promoted' });
    expect(fake.profiles).toHaveLength(1);
    expect(fake.profiles[0]).toMatchObject({ id: 'u-existing', role: 'admin' });
    expect(fake.updateUserById).not.toHaveBeenCalled();
  });

  it('readSeedConfig lists every missing var', () => {
    expect(() => readSeedConfig({})).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL.*SUPABASE_SERVICE_ROLE_KEY.*SUPERADMIN_EMAIL.*SUPERADMIN_PASSWORD/s
    );
  });

  it('rejects short password and invalid email', () => {
    expect(() =>
      readSeedConfig({ ...fullEnv, SUPERADMIN_PASSWORD: 'short' })
    ).toThrow('minimal 8');
    expect(() =>
      readSeedConfig({ ...fullEnv, SUPERADMIN_EMAIL: 'not-an-email' })
    ).toThrow(/email/i);
  });

  it('defaults displayName to Admin Kurator', () => {
    const parsed = readSeedConfig(fullEnv);
    expect(parsed.displayName).toBe('Admin Kurator');
  });

  it('src references the service role key only in the one server-only admin client', () => {
    const files = new Set(grepTree('src', /SERVICE_ROLE/).map((hit) => hit.split(':')[0]));
    expect([...files]).toEqual(['src/lib/supabase/admin.ts']);
  });

  it('no client component can import the service role client', () => {
    const importers = grepTree('src', /from '@\/lib\/supabase\/admin'/).map(
      (hit) => hit.split(':')[0]
    );
    for (const file of new Set(importers)) {
      const source = readFileSync(file, 'utf8');
      expect(source, `${file} must stay server-only`).not.toMatch(/^['"]use client['"]/m);
    }
    // Only the API route may import it; the handler receives it as an injected factory.
    expect([...new Set(importers)]).toEqual(['src/app/api/admins/route.ts']);
  });
});

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../src/types/database';

export interface SeedConfig {
  url: string;
  serviceRoleKey: string;
  email: string;
  password: string;
  displayName: string;
}

export type SeedOutcome = 'created' | 'promoted' | 'unchanged';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const LIST_USERS_PER_PAGE = 200;

export function readSeedConfig(
  env: Record<string, string | undefined>
): SeedConfig {
  const requiredKeys = [
    'NEXT_PUBLIC_SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'SUPERADMIN_EMAIL',
    'SUPERADMIN_PASSWORD',
  ] as const;

  const missing = requiredKeys.filter((k) => !env[k]?.trim());
  if (missing.length > 0) {
    throw new Error(`Variabel lingkungan wajib belum diisi: ${missing.join(', ')}`);
  }

  const url = env.NEXT_PUBLIC_SUPABASE_URL!.trim();
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY!.trim();
  const email = env.SUPERADMIN_EMAIL!.trim().toLowerCase();
  const password = env.SUPERADMIN_PASSWORD!;
  const displayName = env.SUPERADMIN_DISPLAY_NAME?.trim() || 'Admin Kurator';

  if (!EMAIL_RE.test(email)) {
    throw new Error('SUPERADMIN_EMAIL tidak berformat email yang valid.');
  }

  if (password.length < 8) {
    throw new Error('SUPERADMIN_PASSWORD harus minimal 8 karakter.');
  }

  return {
    url,
    serviceRoleKey,
    email,
    password,
    displayName,
  };
}

async function findAuthUserByEmail(
  admin: SupabaseClient<Database>,
  targetEmail: string
): Promise<{ id: string; email?: string } | null> {
  const normalizedTarget = targetEmail.trim().toLowerCase();
  let page = 1;

  while (true) {
    const { data, error } = await admin.auth.admin.listUsers({
      page,
      perPage: LIST_USERS_PER_PAGE,
    });
    if (error) {
      throw new Error(`Gagal memeriksa daftar user auth: ${error.message}`);
    }

    const users = data?.users ?? [];
    const matched = users.find(
      (u) => (u.email ?? '').trim().toLowerCase() === normalizedTarget
    );
    if (matched) {
      return matched;
    }

    if (users.length < LIST_USERS_PER_PAGE) {
      return null;
    }

    page += 1;
  }
}

export async function seedSuperadmin(
  admin: SupabaseClient<Database>,
  cfg: Pick<SeedConfig, 'email' | 'password' | 'displayName'>
): Promise<{ userId: string; outcome: SeedOutcome }> {
  const normalizedEmail = cfg.email.trim().toLowerCase();
  let existingUser = await findAuthUserByEmail(admin, normalizedEmail);
  let created = false;

  if (!existingUser) {
    const { data, error } = await admin.auth.admin.createUser({
      email: normalizedEmail,
      password: cfg.password,
      email_confirm: true,
      user_metadata: { display_name: cfg.displayName },
    });

    if (error || !data.user) {
      throw new Error(
        `Gagal membuat akun superadmin: ${error?.message ?? 'User tidak dikembalikan'}`
      );
    }

    existingUser = data.user;
    created = true;
  }

  const { data: existingProfile, error: profileReadError } = await admin
    .from('profiles')
    .select('id, role')
    .eq('id', existingUser.id)
    .maybeSingle();

  if (profileReadError) {
    throw new Error(`Gagal memeriksa profil admin: ${profileReadError.message}`);
  }

  const { error: upsertError } = await admin
    .from('profiles')
    .upsert(
      {
        id: existingUser.id,
        display_name: cfg.displayName,
        role: 'admin',
      },
      { onConflict: 'id' }
    );

  if (upsertError) {
    throw new Error(`Gagal menyimpan profil admin: ${upsertError.message}`);
  }

  const outcome: SeedOutcome = created
    ? 'created'
    : existingProfile?.role === 'admin'
      ? 'unchanged'
      : 'promoted';

  return { userId: existingUser.id, outcome };
}

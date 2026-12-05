import type { SupabaseClient } from '@supabase/supabase-js';
import { getAdminSession } from '@/lib/auth/admin';
import { isSuperadminEmail } from '@/lib/auth/superadmin';
import { validateAdminAccount } from '@/lib/validation/adminAccount';
import type { Database } from '@/types/database';
import type { HandlerResult } from './boothsHandler';

const DUPLICATE_EMAIL_RE = /already (been )?registered|already exists|email_exists/i;

/**
 * Creates a new admin account. Only the superadmin may call it; the caller is
 * verified from the cookie session, then the account is created through the
 * service-role client (`createAdmin` is only invoked after that check passes).
 */
export async function createAdminAccount(
  sessionClient: SupabaseClient<Database>,
  createAdmin: () => SupabaseClient<Database>,
  rawBody: string,
  env: Record<string, string | undefined> = process.env
): Promise<HandlerResult> {
  const session = await getAdminSession(sessionClient);
  if (session.status === 'anonymous') {
    return { status: 401, body: { error: 'Sesi berakhir. Silakan masuk kembali.' } };
  }
  if (session.status === 'forbidden' || !isSuperadminEmail(session.email, env)) {
    return { status: 403, body: { error: 'Hanya Superadmin yang dapat menambah admin.' } };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return { status: 400, body: { error: 'Permintaan tidak valid.' } };
  }

  const validation = validateAdminAccount(parsed);
  if (!validation.ok) {
    return {
      status: 400,
      body: { error: 'Data akun belum valid.', fields: validation.errors },
    };
  }
  const { displayName, email, password } = validation.value;

  let admin: SupabaseClient<Database>;
  try {
    admin = createAdmin();
  } catch {
    return { status: 500, body: { error: 'Layanan pembuatan akun belum dikonfigurasi.' } };
  }

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: displayName },
  });

  if (error || !data.user) {
    if (error && DUPLICATE_EMAIL_RE.test(`${error.message} ${(error as { code?: string }).code ?? ''}`)) {
      return {
        status: 409,
        body: { error: 'Email sudah terdaftar.', fields: { email: 'Email sudah terdaftar.' } },
      };
    }
    return { status: 500, body: { error: 'Gagal membuat akun admin.' } };
  }

  const { error: profileError } = await admin
    .from('profiles')
    .upsert({ id: data.user.id, display_name: displayName, role: 'admin' }, { onConflict: 'id' });

  if (profileError) {
    // Do not leave an auth user without a profile: it could never sign in as admin.
    await admin.auth.admin.deleteUser(data.user.id).catch(() => undefined);
    return { status: 500, body: { error: 'Gagal menyimpan profil admin.' } };
  }

  return {
    status: 201,
    body: { admin: { id: data.user.id, email, displayName } },
  };
}

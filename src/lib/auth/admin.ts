import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

export type AdminSession =
  | { status: 'anonymous' }
  | { status: 'forbidden'; userId: string }
  | { status: 'admin'; userId: string; displayName: string; email: string | null };

export async function getAdminSession(
  client: SupabaseClient<Database>
): Promise<AdminSession> {
  const {
    data: { user },
    error: authError,
  } = await client.auth.getUser();

  if (authError || !user) {
    return { status: 'anonymous' };
  }

  const { data: profile, error: profileError } = await client
    .from('profiles')
    .select('role, display_name')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError || !profile || profile.role !== 'admin') {
    return { status: 'forbidden', userId: user.id };
  }

  return {
    status: 'admin',
    userId: user.id,
    displayName: profile.display_name || user.email?.split('@')[0] || 'Admin Kurator',
    email: user.email ?? null,
  };
}

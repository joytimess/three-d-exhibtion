import { NextResponse } from 'next/server';
import { createAdminAccount } from '@/lib/api/adminAccountsHandler';
import { createServiceRoleSupabaseClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** Superadmin-only: creates another admin account. */
export async function POST(req: Request): Promise<Response> {
  const client = await createServerSupabaseClient();
  const result = await createAdminAccount(
    client,
    createServiceRoleSupabaseClient,
    await req.text()
  );
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

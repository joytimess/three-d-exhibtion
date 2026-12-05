import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { DashboardWorkspace } from '@/components/dashboard/DashboardWorkspace';
import { Banner } from '@/components/ui/Banner';
import { getAdminSession } from '@/lib/auth/admin';
import { isSuperadminEmail } from '@/lib/auth/superadmin';
import { fetchAllBoothsForAdmin } from '@/lib/supabase/booths';
import { fetchCategories } from '@/lib/supabase/categories';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const supabase = await createServerSupabaseClient();
  const session = await getAdminSession(supabase);

  if (session.status === 'anonymous') {
    redirect('/login?next=/dashboard&reason=auth_required');
  }

  if (session.status === 'forbidden') {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-4 bg-canvas px-6 py-12">
        <Banner tone="danger" title="Akses Ditolak">
          Akun ini tidak memiliki akses Admin.
        </Banner>
        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-canvas"
          >
            Masuk dengan Akun Admin
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink"
          >
            Kembali ke Beranda
          </Link>
        </div>
      </main>
    );
  }

  const [booths, categories] = await Promise.all([
    fetchAllBoothsForAdmin(supabase).catch(() => []),
    fetchCategories(supabase).catch(() => []),
  ]);

  return (
    <main className="min-h-screen bg-canvas text-ink">
      <DashboardWorkspace
        initialBooths={booths}
        categories={categories}
        adminName={session.displayName}
        isSuperadmin={isSuperadminEmail(session.email)}
      />
    </main>
  );
}

import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CurationQueue } from '@/components/admin/CurationQueue';
import { fetchPendingBooths } from '@/lib/supabase/booths';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import type { Booth } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function AdminCurationPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=/admin/curation');
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profile?.role !== 'admin') {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-6 text-center text-slate-100">
        <div className="max-w-md rounded-2xl border border-rose-500/30 bg-slate-900 p-8">
          <h1 className="text-xl font-bold text-rose-300">
            Akses Khusus Admin Kurator
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            Akun Anda tidak memiliki role <code className="text-cyan-300">admin</code> di tabel <code className="text-cyan-300">profiles</code>.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/exhibition"
              className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
            >
              Ke Galeri 3D
            </Link>
            <Link
              href="/dashboard/upload"
              className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 hover:border-slate-500"
            >
              Dashboard Exhibitor
            </Link>
          </div>
        </div>
      </main>
    );
  }

  let pendingBooths: Booth[] = [];
  try {
    pendingBooths = await fetchPendingBooths(supabase);
  } catch {
    pendingBooths = [];
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <CurationQueue initialBooths={pendingBooths} />
    </main>
  );
}

import React from 'react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { UploadWorkForm } from '@/components/dashboard/upload/UploadWorkForm';
import { Banner } from '@/components/ui/Banner';
import { getAdminSession } from '@/lib/auth/admin';
import { fetchAllBoothsForAdmin } from '@/lib/supabase/booths';
import { fetchCategories } from '@/lib/supabase/categories';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export interface DashboardUploadPageProps {
  searchParams?: Promise<{ edit?: string | string[] }>;
}

export default async function DashboardUploadPage({
  searchParams,
}: DashboardUploadPageProps) {
  const supabase = await createServerSupabaseClient();
  const session = await getAdminSession(supabase);

  if (session.status === 'anonymous') {
    redirect('/login?next=/dashboard/upload&reason=auth_required');
  }

  if (session.status === 'forbidden') {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-4 bg-canvas px-6 py-12">
        <Banner tone="danger" title="Akses Ditolak">
          Akun ini tidak memiliki akses Admin.
        </Banner>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink"
        >
          Kembali ke Beranda
        </Link>
      </main>
    );
  }

  const [booths, categories, resolvedParams] = await Promise.all([
    fetchAllBoothsForAdmin(supabase).catch(() => []),
    fetchCategories(supabase).catch(() => []),
    searchParams ? searchParams : Promise.resolve({} as { edit?: string | string[] }),
  ]);

  const rawEdit = resolvedParams?.edit;
  const editId = Array.isArray(rawEdit) ? rawEdit[0] : rawEdit;
  const editBooth = editId ? booths.find((b) => b.id === editId) : undefined;

  if (editId && !editBooth) {
    notFound();
  }

  return (
    <main className="min-h-screen bg-canvas text-ink">
      <UploadWorkForm
        adminId={session.userId}
        categories={categories}
        booths={booths}
        editBooth={editBooth}
      />
    </main>
  );
}

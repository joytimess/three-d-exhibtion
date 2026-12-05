import React from 'react';
import { redirect } from 'next/navigation';
import { UploadBoothForm } from '@/components/dashboard/UploadBoothForm';
import { fetchAllBoothsForAdmin } from '@/lib/supabase/booths';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import type { BoothWithCategory } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function DashboardUploadPage() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=/dashboard/upload');
  }

  let myBooths: BoothWithCategory[] = [];
  try {
    myBooths = await fetchAllBoothsForAdmin(supabase);
  } catch {
    myBooths = [];
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <UploadBoothForm userId={user.id} initialBooths={myBooths} />
    </main>
  );
}

import React from 'react';
import { ExhibitionExperience } from '@/components/exhibition/ExhibitionExperience';
import { fetchApprovedBooths } from '@/lib/supabase/booths';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import type { Booth } from '@/types/database';

export const dynamic = 'force-dynamic';

async function loadApprovedBooths(): Promise<Booth[]> {
  try {
    const supabase = await createServerSupabaseClient();
    return await fetchApprovedBooths(supabase);
  } catch {
    return [];
  }
}

export default async function ExhibitionPage() {
  const approvedBooths = await loadApprovedBooths();
  return <ExhibitionExperience initialBooths={approvedBooths} />;
}

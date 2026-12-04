import React from 'react';
import { ExhibitionExperience } from '@/components/exhibition/ExhibitionExperience';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import type { Booth } from '@/types/database';

export const dynamic = 'force-dynamic';

async function loadApprovedBooths(): Promise<Booth[]> {
  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from('booths')
      .select('*')
      .eq('status', 'approved')
      .order('slot_index', { ascending: true });

    if (error || !data) {
      return [];
    }
    return data;
  } catch {
    return [];
  }
}

export default async function ExhibitionPage() {
  const approvedBooths = await loadApprovedBooths();
  return <ExhibitionExperience initialBooths={approvedBooths} />;
}

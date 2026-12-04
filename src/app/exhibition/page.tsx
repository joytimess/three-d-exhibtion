import React from 'react';
import { ExhibitionExperience } from '@/components/exhibition/ExhibitionExperience';
import { fetchApprovedBooths } from '@/lib/supabase/booths';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import type { Booth } from '@/types/database';

export const dynamic = 'force-dynamic';

async function loadExhibitionData(): Promise<{
  booths: Booth[];
  initialNickname?: string;
}> {
  try {
    const supabase = await createServerSupabaseClient();
    const [booths, userResult] = await Promise.all([
      fetchApprovedBooths(supabase),
      supabase.auth.getUser(),
    ]);

    let initialNickname: string | undefined;
    const user = userResult.data?.user;
    if (user) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('display_name')
        .eq('id', user.id)
        .maybeSingle();

      initialNickname =
        profile?.display_name ??
        user.email?.split('@')[0] ??
        undefined;
    }

    return { booths, initialNickname };
  } catch {
    return { booths: [] };
  }
}

export default async function ExhibitionPage() {
  const { booths, initialNickname } = await loadExhibitionData();
  return (
    <ExhibitionExperience
      initialBooths={booths}
      initialNickname={initialNickname}
    />
  );
}

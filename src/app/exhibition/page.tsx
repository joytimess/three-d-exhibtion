import React from 'react';
import { ExhibitionExperience } from '@/components/exhibition/ExhibitionExperience';
import { fetchPublishedBooths } from '@/lib/supabase/booths';
import { fetchCategories } from '@/lib/supabase/categories';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import type { BoothWithCategory, Category } from '@/types/database';

export const dynamic = 'force-dynamic';

async function loadExhibitionData(): Promise<{
  booths: BoothWithCategory[];
  categories: Category[];
  initialNickname?: string;
}> {
  try {
    const supabase = await createServerSupabaseClient();
    const [booths, categories, userResult] = await Promise.all([
      fetchPublishedBooths(supabase),
      fetchCategories(supabase),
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

    return { booths, categories, initialNickname };
  } catch {
    return { booths: [], categories: [] };
  }
}

export interface ExhibitionPageProps {
  searchParams?: Promise<{ booth?: string | string[] }>;
}

export default async function ExhibitionPage({
  searchParams,
}: ExhibitionPageProps) {
  const [{ booths, categories, initialNickname }, resolvedParams] = await Promise.all([
    loadExhibitionData(),
    searchParams ? searchParams : Promise.resolve({} as { booth?: string | string[] }),
  ]);

  const rawBoothParam = resolvedParams?.booth;
  const initialBoothId = Array.isArray(rawBoothParam)
    ? rawBoothParam[0] ?? null
    : typeof rawBoothParam === 'string'
      ? rawBoothParam
      : null;

  return (
    <ExhibitionExperience
      initialBooths={booths}
      categories={categories}
      initialNickname={initialNickname}
      initialBoothId={initialBoothId}
    />
  );
}

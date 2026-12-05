import type { SupabaseClient } from '@supabase/supabase-js';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import type { Category, Database } from '@/types/database';

function resolveClient(
  client?: SupabaseClient<Database>
): SupabaseClient<Database> {
  return client ?? createBrowserSupabaseClient();
}

export async function fetchCategories(
  client?: SupabaseClient<Database>
): Promise<Category[]> {
  const supabase = resolveClient(client);
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('sort_order', { ascending: true });

  if (error) {
    throw new Error(`Gagal memuat kategori: ${error.message}`);
  }

  return (data ?? []) as Category[];
}

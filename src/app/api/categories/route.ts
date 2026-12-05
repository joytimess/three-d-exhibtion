import { NextResponse } from 'next/server';
import { fetchCategories } from '@/lib/supabase/categories';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function GET() {
  try {
    const client = await createServerSupabaseClient();
    const categories = await fetchCategories(client);
    return NextResponse.json(
      { categories },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, max-age=300',
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: 'Gagal memuat kategori.' },
      { status: 500 }
    );
  }
}

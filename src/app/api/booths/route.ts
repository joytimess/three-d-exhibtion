import { NextResponse } from 'next/server';
import { createBooth } from '@/lib/api/boothsHandler';
import { fetchPublishedBooths } from '@/lib/supabase/booths';
import { createServerSupabaseClient } from '@/lib/supabase/server';

/** Public list of published (Tayang) booths. The response is never cached. */
export async function GET(): Promise<Response> {
  try {
    const client = await createServerSupabaseClient();
    const booths = await fetchPublishedBooths(client);
    return NextResponse.json(
      { booths },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Gagal memuat karya' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export async function POST(req: Request) {
  const client = await createServerSupabaseClient();
  const result = await createBooth(client, await req.text());
  return NextResponse.json(result.body, { status: result.status });
}

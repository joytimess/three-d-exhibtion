import { NextResponse } from 'next/server';
import { createBooth } from '@/lib/api/boothsHandler';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function POST(req: Request) {
  const client = await createServerSupabaseClient();
  const result = await createBooth(client, await req.text());
  return NextResponse.json(result.body, { status: result.status });
}

import { NextResponse } from 'next/server';
import { deleteBooth, patchBoothStatus } from '@/lib/api/boothsHandler';
import { createServerSupabaseClient } from '@/lib/supabase/server';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: Request, context: RouteContext) {
  const { id } = await context.params;
  let body: unknown;
  try {
    body = JSON.parse(await req.text());
  } catch {
    return NextResponse.json(
      { error: 'Format permintaan tidak valid.' },
      { status: 400 }
    );
  }

  const client = await createServerSupabaseClient();
  const result = await patchBoothStatus(client, id, body);
  return NextResponse.json(result.body, { status: result.status });
}

export async function DELETE(_req: Request, context: RouteContext) {
  const { id } = await context.params;
  const client = await createServerSupabaseClient();
  const result = await deleteBooth(client, id);
  return NextResponse.json(result.body, { status: result.status });
}

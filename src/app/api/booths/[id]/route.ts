import { NextResponse } from 'next/server';
import { deleteBooth, updateBooth } from '@/lib/api/boothsHandler';
import { createServerSupabaseClient } from '@/lib/supabase/server';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: Request, context: RouteContext) {
  const { id } = await context.params;
  const client = await createServerSupabaseClient();
  const result = await updateBooth(client, id, await req.text());
  return NextResponse.json(result.body, { status: result.status });
}

export async function DELETE(_req: Request, context: RouteContext) {
  const { id } = await context.params;
  const client = await createServerSupabaseClient();
  const result = await deleteBooth(client, id);
  return NextResponse.json(result.body, { status: result.status });
}

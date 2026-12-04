import { describe, it, expectTypeOf } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Booth, BoothInsert, Database } from '@/types/database';
import type { createBrowserSupabaseClient } from '@/lib/supabase/client';
import type { createServerSupabaseClient } from '@/lib/supabase/server';

describe('typed Supabase client inference', () => {
  it('preserves Database schema types without collapsing tables or RPCs to never', () => {
    type BrowserClient = ReturnType<typeof createBrowserSupabaseClient>;
    type ServerClient = Awaited<ReturnType<typeof createServerSupabaseClient>>;

    expectTypeOf<BrowserClient>().toMatchTypeOf<SupabaseClient<Database>>();
    expectTypeOf<ServerClient>().toMatchTypeOf<SupabaseClient<Database>>();

    const verifyQueries = (client: BrowserClient) => {
      const selectQuery = client.from('booths').select('*');
      const insertPayload: BoothInsert = {
        owner_id: '00000000-0000-0000-0000-000000000001',
        title: 'Zoetrope',
        model_url: 'https://example.supabase.co/storage/v1/object/public/exhibition-assets/models/u/a.glb',
        poster_url: 'https://example.supabase.co/storage/v1/object/public/exhibition-assets/posters/u/a.webp',
      };
      const insertQuery = client.from('booths').insert(insertPayload);
      const approveCall = client.rpc('approve_booth', {
        p_booth_id: '00000000-0000-0000-0000-000000000002',
      });
      return { selectQuery, insertQuery, approveCall };
    };

    type Queries = ReturnType<typeof verifyQueries>;
    type SelectData = NonNullable<Awaited<Queries['selectQuery']>['data']>;
    type ApproveData = NonNullable<Awaited<Queries['approveCall']>['data']>;

    expectTypeOf<SelectData>().toEqualTypeOf<Booth[]>();
    expectTypeOf<ApproveData>().toEqualTypeOf<number>();
  });
});

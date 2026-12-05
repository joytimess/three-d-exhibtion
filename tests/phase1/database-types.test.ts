import { describe, it, expectTypeOf } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Booth, BoothInsert, Category, Database } from '@/types/database';
import type { createBrowserSupabaseClient } from '@/lib/supabase/client';
import type { createServerSupabaseClient } from '@/lib/supabase/server';

describe('typed Supabase client inference', () => {
  it('preserves Database schema types without collapsing tables or RPCs to never', () => {
    type BrowserClient = ReturnType<typeof createBrowserSupabaseClient>;
    type ServerClient = Awaited<ReturnType<typeof createServerSupabaseClient>>;

    expectTypeOf<BrowserClient>().toMatchTypeOf<SupabaseClient<Database>>();
    expectTypeOf<ServerClient>().toMatchTypeOf<SupabaseClient<Database>>();

    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- type-level check only, never invoked
    const verifyQueries = (client: BrowserClient) => {
      const selectQuery = client.from('booths').select('*');
      const categoriesQuery = client.from('categories').select('*');
      const insertPayload: BoothInsert = {
        owner_id: '00000000-0000-0000-0000-000000000001',
        title: 'Zoetrope',
        description: 'Silinder animasi optik abad ke-19.',
        category_id: '00000000-0000-0000-0000-000000000010',
        model_url: 'https://example.supabase.co/storage/v1/object/public/exhibition-assets/models/u/a.glb',
        poster_url: 'https://example.supabase.co/storage/v1/object/public/exhibition-assets/posters/u/a.webp',
        slot_index: 0,
      };
      const insertQuery = client.from('booths').insert(insertPayload);
      const isAdminCall = client.rpc('is_admin');
      return { selectQuery, categoriesQuery, insertQuery, isAdminCall };
    };

    type Queries = ReturnType<typeof verifyQueries>;
    type SelectData = NonNullable<Awaited<Queries['selectQuery']>['data']>;
    type CategoriesData = NonNullable<Awaited<Queries['categoriesQuery']>['data']>;
    type IsAdminData = NonNullable<Awaited<Queries['isAdminCall']>['data']>;

    expectTypeOf<SelectData>().toEqualTypeOf<Booth[]>();
    expectTypeOf<CategoriesData>().toEqualTypeOf<Category[]>();
    expectTypeOf<IsAdminData>().toEqualTypeOf<boolean>();
  });
});

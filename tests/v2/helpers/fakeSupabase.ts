import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

export interface RecordedQueryResult<T = unknown> {
  client: SupabaseClient<Database>;
  table: string | null;
  select: string | null;
  eq: [string, unknown] | null;
  order: [string, { ascending?: boolean } | undefined] | null;
  result: { data: T; error: { message: string } | null };
}

export function recordQuery<T>(result: {
  data: T;
  error: { message: string } | null;
}): RecordedQueryResult<T> {
  const state: RecordedQueryResult<T> = {
    client: null as unknown as SupabaseClient<Database>,
    table: null,
    select: null,
    eq: null,
    order: null,
    result,
  };

  const chain = {
    select(columns: string) {
      state.select = columns;
      return chain;
    },
    eq(col: string, val: unknown) {
      state.eq = [col, val];
      return chain;
    },
    order(col: string, opts?: { ascending?: boolean }) {
      state.order = [col, opts];
      return Promise.resolve(result);
    },
    then(onFulfilled: (value: typeof result) => unknown, onRejected?: (reason: unknown) => unknown) {
      return Promise.resolve(result).then(onFulfilled, onRejected);
    },
  };

  state.client = {
    from(table: string) {
      state.table = table;
      return chain;
    },
  } as unknown as SupabaseClient<Database>;

  return state;
}

export function fakeError(message: string): SupabaseClient<Database> {
  return recordQuery({ data: null, error: { message } }).client;
}

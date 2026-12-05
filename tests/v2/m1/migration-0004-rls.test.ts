import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/0004_v2_rls_storage.sql'
);

function readNormalizedSql(): string {
  const sql = readFileSync(MIGRATION_PATH, 'utf8');
  return sql.replace(/\s+/g, ' ');
}

describe('0004_v2_rls_storage.sql contract', () => {
  it('anon can only read published booths', () => {
    const norm = readNormalizedSql();
    expect(norm).toMatch(
      /CREATE POLICY "booths_select_published_or_admin" ON public\.booths FOR SELECT TO anon, authenticated USING \( ?status = 'published' OR public\.is_admin\(\) ?\)/
    );
  });

  it('categories are public-read', () => {
    const norm = readNormalizedSql();
    expect(norm).toMatch(
      /"categories_select_all" ON public\.categories FOR SELECT TO anon, authenticated USING \(true\)/
    );
  });

  it('enables RLS on categories', () => {
    const norm = readNormalizedSql();
    expect(norm).toContain('ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY');
  });

  it.each(['INSERT', 'UPDATE', 'DELETE'])('booths %s is admin-only', (op) => {
    const norm = readNormalizedSql();
    expect(norm).toMatch(
      new RegExp(`ON public\\.booths FOR ${op} TO authenticated[^;]*public\\.is_admin\\(\\)`)
    );
  });

  it('no owner-folder storage writes remain', () => {
    const norm = readNormalizedSql();
    expect(norm).not.toMatch(/auth\.uid\(\)::text/);
  });

  it('no anon profile reads', () => {
    const norm = readNormalizedSql();
    expect(norm).not.toMatch(/ON public\.profiles FOR SELECT TO anon/);
  });
});

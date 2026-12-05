import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/0003_v2_admin_categories_schema.sql'
);

function readNormalizedSql(): string {
  const sql = readFileSync(MIGRATION_PATH, 'utf8');
  return sql.replace(/\s+/g, ' ');
}

describe('0003_v2_admin_categories_schema.sql contract', () => {
  it('recreates booth_status as draft|published', () => {
    const norm = readNormalizedSql();
    expect(norm).toMatch(/CREATE TYPE public\.booth_status AS ENUM \('draft', 'published'\)/);
  });

  it('recreates user_role without exhibitor', () => {
    const norm = readNormalizedSql();
    expect(norm).toMatch(/CREATE TYPE public\.user_role AS ENUM \('admin'\)/);
    expect(norm.match(/'exhibitor'/g)?.length ?? 0).toBeLessThanOrEqual(1);
  });

  it.each([
    ['thaumatrope', 'Thaumatrope', 1],
    ['zoetrope', 'Zoetrope', 2],
    ['flipbook-kineograph', 'Flipbook / Kineograph', 3],
    ['praxinoscope', 'Praxinoscope', 4],
    ['zoopraxiscope', 'Zoopraxiscope', 5],
    ['phenakistoscope', 'Phenakistoscope', 6],
  ])('seeds %s idempotently', (slug, name, order) => {
    const norm = readNormalizedSql();
    expect(norm).toContain(`('${slug}', '${name}', ${order})`);
  });

  it('seed is idempotent', () => {
    const norm = readNormalizedSql();
    expect(norm).toMatch(/ON CONFLICT \(slug\) DO UPDATE/);
  });

  it('adds NOT NULL indexed category FK', () => {
    const norm = readNormalizedSql();
    expect(norm).toMatch(/ALTER COLUMN category_id SET NOT NULL/);
    expect(norm).toMatch(/CREATE INDEX booths_category_id_idx ON public\.booths \(category_id\)/);
  });

  it('enforces 32 unique slots', () => {
    const norm = readNormalizedSql();
    expect(norm).toMatch(/CHECK \(slot_index BETWEEN 0 AND 31\)/);
    expect(norm).toMatch(/CREATE UNIQUE INDEX booths_slot_index_uidx ON public\.booths \(slot_index\)/);
  });

  it('drops curation RPCs and exhibitor trigger', () => {
    const norm = readNormalizedSql();
    expect(norm).toContain('DROP FUNCTION IF EXISTS public.approve_booth(uuid, integer)');
    expect(norm).toContain('DROP FUNCTION IF EXISTS public.reject_booth(uuid, text)');
    expect(norm).toContain('DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users');
    expect(norm).toContain('DROP FUNCTION IF EXISTS public.handle_new_user()');
  });

  it('runs in one transaction', () => {
    const norm = readNormalizedSql();
    expect(norm).toMatch(/^.*BEGIN;/);
    expect(norm.trim()).toMatch(/COMMIT;$/);
  });
});

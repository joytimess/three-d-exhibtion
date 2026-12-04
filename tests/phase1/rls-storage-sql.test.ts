import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/0002_rls_and_storage.sql'
);

function readMigration(): string {
  return fs.readFileSync(MIGRATION_PATH, 'utf8');
}

describe('0002_rls_and_storage.sql contract', () => {
  it('enables Row Level Security on both public.profiles and public.booths', () => {
    const sql = readMigration();
    expect(sql).toMatch(/ALTER TABLE public\.profiles ENABLE ROW LEVEL SECURITY/i);
    expect(sql).toMatch(/ALTER TABLE public\.booths ENABLE ROW LEVEL SECURITY/i);
  });

  it('defines public.is_admin() security definer helper', () => {
    const sql = readMigration();
    expect(sql).toMatch(/CREATE OR REPLACE FUNCTION public\.is_admin\(\)\s+RETURNS boolean/i);
    expect(sql).toMatch(/SECURITY DEFINER/i);
  });

  it('prevents exhibitor role escalation on profiles UPDATE policy', () => {
    const sql = readMigration();
    expect(sql).toMatch(/CREATE POLICY "profiles_update_own_non_role"/i);
    expect(sql).toMatch(/role\s*=\s*\(\s*SELECT p\.role FROM public\.profiles p WHERE p\.id = auth\.uid\(\)\s*\)/i);
  });

  it('restricts booths SELECT, INSERT, UPDATE, DELETE by ownership, status, and admin role', () => {
    const sql = readMigration();
    expect(sql).toMatch(/status = 'approved'/i);
    expect(sql).toMatch(/auth\.uid\(\) = owner_id/i);
    expect(sql).toMatch(/status = 'pending_review'\s+AND\s+slot_index IS NULL/i);
    expect(sql).toMatch(/status IN \('pending_review',\s*'rejected'\)/i);
    expect(sql).toMatch(/public\.is_admin\(\)/i);
  });

  it('creates public exhibition-assets bucket with 8MB file_size_limit', () => {
    const sql = readMigration();
    expect(sql).toMatch(/INSERT INTO storage\.buckets/i);
    expect(sql).toContain("'exhibition-assets'");
    expect(sql).toContain('8388608');
  });

  it('restricts storage.objects writes to models/{uid} and posters/{uid} or admin', () => {
    const sql = readMigration();
    expect(sql).toMatch(/ON storage\.objects\s+FOR SELECT/i);
    expect(sql).toMatch(/ON storage\.objects\s+FOR INSERT/i);
    expect(sql).toMatch(/ON storage\.objects\s+FOR UPDATE/i);
    expect(sql).toMatch(/ON storage\.objects\s+FOR DELETE/i);
    expect(sql).toMatch(/\(storage\.foldername\(name\)\)\[1\] IN \('models', 'posters'\)/i);
    expect(sql).toMatch(/\(storage\.foldername\(name\)\)\[2\] = auth\.uid\(\)::text/i);
  });
});

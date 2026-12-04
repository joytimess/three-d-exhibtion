import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/0001_initial_schema.sql'
);

function readMigration(): string {
  return fs.readFileSync(MIGRATION_PATH, 'utf8');
}

describe('0001_initial_schema.sql contract', () => {
  it('defines all required PostgreSQL ENUM types and values', () => {
    const sql = readMigration();
    expect(sql).toMatch(/CREATE TYPE public\.user_role AS ENUM\s*\(\s*'exhibitor'\s*,\s*'admin'\s*\)/i);
    expect(sql).toMatch(
      /CREATE TYPE public\.interaction_type AS ENUM\s*\(\s*'static'\s*,\s*'axis_spin'\s*,\s*'animation_clip'\s*\)/i
    );
    expect(sql).toMatch(/CREATE TYPE public\.spin_axis AS ENUM\s*\(\s*'x'\s*,\s*'y'\s*,\s*'z'\s*\)/i);
    expect(sql).toMatch(
      /CREATE TYPE public\.booth_status AS ENUM\s*\(\s*'pending_review'\s*,\s*'approved'\s*,\s*'rejected'\s*,\s*'archived'\s*\)/i
    );
  });

  it('defines public.profiles with auth.users FK and default exhibitor role', () => {
    const sql = readMigration();
    expect(sql).toMatch(/CREATE TABLE public\.profiles/i);
    expect(sql).toMatch(/id\s+uuid\s+PRIMARY KEY\s+REFERENCES auth\.users\s*\(\s*id\s*\)\s+ON DELETE CASCADE/i);
    expect(sql).toMatch(/display_name\s+text\s+NOT NULL/i);
    expect(sql).toMatch(/role\s+public\.user_role\s+NOT NULL\s+DEFAULT\s+'exhibitor'/i);
    expect(sql).toMatch(/created_at\s+timestamptz\s+NOT NULL\s+DEFAULT\s+now\(\)/i);
  });

  it('defines public.booths with all PRD columns and RPM/slot constraints', () => {
    const sql = readMigration();
    expect(sql).toMatch(/CREATE TABLE public\.booths/i);
    for (const col of [
      'owner_id',
      'title',
      'description',
      'category',
      'model_url',
      'poster_url',
      'interaction_type',
      'spin_axis',
      'default_rpm',
      'max_rpm',
      'status',
      'rejection_reason',
      'slot_index',
      'created_at',
      'updated_at',
    ]) {
      expect(sql).toContain(col);
    }
    expect(sql).toMatch(/CHECK\s*\(\s*default_rpm\s*>=\s*0/i);
    expect(sql).toMatch(/CHECK\s*\(\s*max_rpm\s*>=\s*0/i);
    expect(sql).toMatch(/CHECK\s*\(\s*default_rpm\s*<=\s*max_rpm\s*\)/i);
    expect(sql).toMatch(/CHECK\s*\(\s*slot_index\s+IS\s+NULL\s+OR\s+slot_index\s*>=\s*0\s*\)/i);
    expect(sql).toMatch(
      /CONSTRAINT\s+booths_approved_slot_not_null\s+CHECK\s*\(\s*status\s*<>\s*'approved'\s+OR\s+slot_index\s+IS\s+NOT\s+NULL\s*\)/i
    );
  });

  it('creates partial unique index on slot_index WHERE status = approved', () => {
    const sql = readMigration();
    expect(sql).toMatch(
      /CREATE UNIQUE INDEX booths_approved_slot_index_uidx\s+ON public\.booths\s*\(\s*slot_index\s*\)\s+WHERE\s+status\s*=\s*'approved'/i
    );
  });

  it('defines trigger on auth.users to auto-create exhibitor profile', () => {
    const sql = readMigration();
    expect(sql).toMatch(/CREATE OR REPLACE FUNCTION public\.handle_new_user\(\)/i);
    expect(sql).toMatch(/CREATE TRIGGER on_auth_user_created/i);
    expect(sql).toMatch(/AFTER INSERT ON auth\.users/i);
  });

  it('defines atomic approve_booth RPC with advisory lock and admin check', () => {
    const sql = readMigration();
    expect(sql).toMatch(
      /CREATE OR REPLACE FUNCTION public\.approve_booth\s*\(\s*p_booth_id\s+uuid\s*,\s*p_requested_slot\s+integer\s+DEFAULT\s+NULL\s*\)\s+RETURNS\s+integer/i
    );
    expect(sql).toMatch(/SECURITY DEFINER/i);
    expect(sql).toMatch(/pg_advisory_xact_lock\s*\(/i);
    expect(sql).toMatch(/role\s*=\s*'admin'/i);
    expect(sql).toMatch(/FOR UPDATE/i);
    expect(sql).toMatch(/IF\s+v_current_status\s*=\s*'approved'\s+AND\s+p_requested_slot\s+IS\s+NULL\s+AND\s+v_current_slot\s+IS\s+NOT\s+NULL\s+THEN/i);
  });

  it('defines reject_booth RPC checking admin, non-empty reason, and clearing slot_index', () => {
    const sql = readMigration();
    expect(sql).toMatch(
      /CREATE OR REPLACE FUNCTION public\.reject_booth\s*\(\s*p_booth_id\s+uuid\s*,\s*p_reason\s+text\s*\)\s+RETURNS\s+void/i
    );
    expect(sql).toMatch(/slot_index\s*=\s*NULL/i);
    expect(sql).toMatch(/rejection_reason\s*=\s*btrim\(p_reason\)/i);
  });
});

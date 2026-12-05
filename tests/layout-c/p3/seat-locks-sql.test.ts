import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SEAT_NODE_IDS } from '@/lib/three/layoutCContract';

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/0005_seat_locks.sql'
);

function readMigration(): string {
  return fs.readFileSync(MIGRATION_PATH, 'utf8');
}

/** Text of one CREATE FUNCTION block, from its header up to the next function. */
function functionBlock(sql: string, name: string): string {
  const start = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  expect(start, `function ${name} is defined`).toBeGreaterThanOrEqual(0);
  const next = sql.indexOf('CREATE OR REPLACE FUNCTION', start + 1);
  return sql.slice(start, next === -1 ? undefined : next);
}

describe('0005_seat_locks.sql: atomic seat locks (plan-03 Task 2)', () => {
  it('primary key is per room', () => {
    expect(readMigration()).toMatch(/PRIMARY KEY \(room_id, seat_id\)/i);
  });

  it('restricts seat ids to the 10 contract seats', () => {
    const sql = readMigration();
    for (const seatId of SEAT_NODE_IDS) {
      expect(sql).toContain(`'${seatId}'`);
    }
    expect(sql).not.toContain("'Seat_Lounge_05'");
  });

  it('functions are security definer with pinned search_path', () => {
    const sql = readMigration();
    for (const name of ['request_seat', 'heartbeat_seat', 'release_seat']) {
      const block = functionBlock(sql, name);
      expect(block, `${name} is SECURITY DEFINER`).toMatch(/SECURITY DEFINER/);
      expect(block, `${name} pins search_path`).toMatch(
        /SET search_path = public/
      );
    }
  });

  it('atomic upsert', () => {
    expect(readMigration()).toMatch(
      /ON CONFLICT \(room_id, seat_id\) DO UPDATE SET heartbeat_at = now\(\)\s+WHERE public\.seat_locks\.player_id = EXCLUDED\.player_id/i
    );
  });

  it('stale locks are reclaimed', () => {
    expect(readMigration()).toMatch(/heartbeat_at < now\(\) - interval '15 seconds'/i);
  });

  it('no direct table access', () => {
    const sql = readMigration();
    expect(sql).toMatch(/REVOKE ALL ON public\.seat_locks FROM anon, authenticated/i);
    expect(sql).toMatch(/ENABLE ROW LEVEL SECURITY/i);
    expect(sql).not.toMatch(/CREATE POLICY[^;]*seat_locks/i);
  });

  it('RPC execute is revoked from PUBLIC and granted to anon and authenticated', () => {
    const sql = readMigration();
    for (const signature of [
      'request_seat(text, text, text)',
      'heartbeat_seat(text, text, text)',
      'release_seat(text, text)',
    ]) {
      expect(sql).toContain(`REVOKE EXECUTE ON FUNCTION public.${signature} FROM PUBLIC`);
      expect(sql).toContain(
        `GRANT EXECUTE ON FUNCTION public.${signature} TO anon, authenticated`
      );
    }
  });
});

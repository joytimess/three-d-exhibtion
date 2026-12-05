import { createClient } from '@supabase/supabase-js';
import type { Database } from '../src/types/database';
import { readSeedConfig, seedSuperadmin } from './lib/seedSuperadmin';

async function main(): Promise<void> {
  const cfg = readSeedConfig(process.env);
  const admin = createClient<Database>(cfg.url, cfg.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const result = await seedSuperadmin(admin, {
    email: cfg.email,
    password: cfg.password,
    displayName: cfg.displayName,
  });

  console.log(`Superadmin ${cfg.email}: ${result.outcome}`);
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`Gagal menjalankan seed:superadmin: ${message}`);
  process.exit(1);
});

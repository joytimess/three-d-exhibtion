import { createClient } from '@supabase/supabase-js';
import { pathToFileURL } from 'node:url';

export function evaluateRlsChecks(r) {
  const failures = [];
  if (r.draftRows !== 0) failures.push('anon dapat membaca draft');
  if (!r.publishedRowsHaveOnlyPublished) failures.push('anon melihat karya non-published');
  if (r.categories !== 6) failures.push(`jumlah kategori harus 6 (ditemukan ${r.categories})`);
  if (r.anonInsertError === null) failures.push('anon berhasil menyisipkan booth');
  if (r.profilesRows !== 0) failures.push('anon dapat membaca profiles');
  return { ok: failures.length === 0, failures };
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) {
    console.error('NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY belum diset (.env.local).');
    process.exit(1);
  }
  const supabase = createClient(url, anon, { auth: { persistSession: false } });

  const draft = await supabase.from('booths').select('id', { count: 'exact', head: true }).eq('status', 'draft');
  const all = await supabase.from('booths').select('id,status');
  const cats = await supabase.from('categories').select('id', { count: 'exact', head: true });
  const insert = await supabase.from('booths').insert({ title: 'rls-probe' });
  const profiles = await supabase.from('profiles').select('id');

  const result = evaluateRlsChecks({
    draftRows: draft.count ?? (draft.error ? -1 : 0),
    publishedRowsHaveOnlyPublished: (all.data ?? []).every((row) => row.status === 'published'),
    categories: cats.count ?? 0,
    anonInsertError: insert.error ? insert.error.message : null,
    profilesRows: (profiles.data ?? []).length,
  });

  if (!result.ok) {
    console.error('RLS GAGAL:\n- ' + result.failures.join('\n- '));
    process.exit(1);
  }
  console.log('RLS OK');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

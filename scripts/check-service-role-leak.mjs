import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const MARKERS = ['SUPABASE_SERVICE_ROLE_KEY', 'service_role'];

export function findLeaks(files, secret) {
  const hits = [];
  for (const file of files) {
    for (const marker of MARKERS) {
      if (file.content.includes(marker)) {
        hits.push(`${file.path}: ${marker}`);
      }
    }
    if (secret && secret.length >= 16 && file.content.includes(secret)) {
      hits.push(`${file.path}: nilai kunci service-role`);
    }
  }
  return hits;
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      walk(full, out);
    } else if (/\.(js|map|json)$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

function main() {
  const root = '.next/static';
  if (!existsSync(root)) {
    console.error('Jalankan npm run build terlebih dahulu.');
    process.exit(1);
  }
  const files = walk(root).map((path) => ({ path, content: readFileSync(path, 'utf8') }));
  const hits = findLeaks(files, process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (hits.length > 0) {
    console.error('Service-role bocor di bundle klien:\n- ' + hits.join('\n- '));
    process.exit(1);
  }
  console.log('No service-role material in .next/static');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

export function grepTree(dir: string, regex: RegExp): string[] {
  const root = path.resolve(process.cwd(), dir);
  const hits: string[] = [];

  function walk(current: string) {
    let entries: string[];
    try {
      entries = readdirSync(current);
    } catch {
      return;
    }

    for (const entry of entries) {
      if (entry === 'node_modules' || entry === '.next') continue;
      const fullPath = path.join(current, entry);
      const stat = statSync(fullPath);
      if (stat.isDirectory()) {
        walk(fullPath);
      } else if (/\.(ts|tsx|js|jsx|mjs|cjs|css)$/.test(entry)) {
        const content = readFileSync(fullPath, 'utf8');
        const lines = content.split(/\r?\n/);
        lines.forEach((line, idx) => {
          if (regex.test(line)) {
            const rel = path.relative(process.cwd(), fullPath).replace(/\\/g, '/');
            hits.push(`${rel}:${idx + 1}`);
          }
        });
      }
    }
  }

  walk(root);
  return hits;
}

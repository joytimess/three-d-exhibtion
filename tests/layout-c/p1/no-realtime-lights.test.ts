import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const THREE_DIR = path.resolve(process.cwd(), 'src/components/three');

function listTsx(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listTsx(full));
    else if (entry.name.endsWith('.tsx')) out.push(full);
  }
  return out;
}

// Inspect3DCanvas is a separate canvas (Hero/3D modal) and keeps its own lights.
const sceneFiles = listTsx(THREE_DIR)
  .filter((f) => path.basename(f) !== 'Inspect3DCanvas.tsx')
  .map((f) => ({ file: path.relative(THREE_DIR, f), src: fs.readFileSync(f, 'utf8') }));

describe('museum scene lighting contract (PRD FR-01)', () => {
  it('scans a non-trivial set of scene files', () => {
    expect(sceneFiles.length).toBeGreaterThan(5);
  });

  it('contains no pointLight, spotLight or ambientLight in src/components/three', () => {
    const offenders = sceneFiles
      .filter((f) => /<(pointLight|spotLight|ambientLight)\b/.test(f.src))
      .map((f) => f.file);
    expect(offenders).toEqual([]);
  });

  it('contains exactly one directionalLight across scene files', () => {
    const total = sceneFiles.reduce(
      (n, f) => n + (f.src.match(/<directionalLight\b/g)?.length ?? 0),
      0
    );
    expect(total).toBe(1);
  });
});

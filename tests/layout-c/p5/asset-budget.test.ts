import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AVATAR_MODEL_URLS,
  FOOTPRINT_MARKER_URL,
  KIOSK_MAP_TEXTURE_URLS,
  MUSEUM_LAYOUT_URL,
} from '@/lib/constants/exhibition';

/** Core assets every visitor downloads: museum, 3 avatars, footprint, 3 kiosk PNGs. */
const CORE_ASSET_URLS: readonly string[] = [
  MUSEUM_LAYOUT_URL,
  ...Object.values(AVATAR_MODEL_URLS),
  FOOTPRINT_MARKER_URL,
  ...Object.values(KIOSK_MAP_TEXTURE_URLS),
];

const BUDGET_BYTES = 6.5 * 1024 * 1024;

function publicFile(url: string): string {
  return path.join(process.cwd(), 'public', url.replace(/^\//, ''));
}

describe('Plan-05 Task 4: asset budget (regression guard)', () => {
  it('core assets within 6.5 MB', () => {
    expect(CORE_ASSET_URLS).toHaveLength(8);
    // statSync throws for a missing file, so a removed asset fails here rather than passing silently.
    const total = CORE_ASSET_URLS.reduce(
      (sum, url) => sum + fs.statSync(publicFile(url)).size,
      0
    );
    expect(total).toBeLessThanOrEqual(BUDGET_BYTES);
  });

  it('no hero GLB referenced by the museum scene', () => {
    const dir = path.join(process.cwd(), 'src', 'components', 'three');
    const files = fs
      .readdirSync(dir)
      .filter((name) => /\.tsx?$/.test(name) && name !== 'Inspect3DCanvas.tsx');
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const source = fs.readFileSync(path.join(dir, file), 'utf8');
      expect(source, file).not.toContain('HERO_MODEL_URL');
      expect(source, file).not.toContain('hero_joseph_plateau');
    }
  });
});

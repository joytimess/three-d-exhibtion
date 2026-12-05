import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { THEME_HEX } from '@/lib/constants/theme';
import { grepTree } from '../helpers/grepTree';

function kebab(name: string): string {
  return name.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

const LEGACY_COLOR_RE =
  /#0b0f17|\b(?:bg|text|border|from|to|via|ring|shadow|fill|stroke|accent|outline|divide|placeholder|decoration)-(?:cyan|purple|violet|indigo|fuchsia)-\d|slate-9\d\d/i;

describe('v2 Editorial Light Gallery design tokens & purge', () => {
  const css = readFileSync(path.resolve(process.cwd(), 'src/app/globals.css'), 'utf8');
  const layout = readFileSync(path.resolve(process.cwd(), 'src/app/layout.tsx'), 'utf8');

  it.each(Object.entries(THEME_HEX))('globals.css defines %s as %s', (name, hex) => {
    expect(css).toMatch(new RegExp(`--color-${kebab(name)}:\\s*${hex}`, 'i'));
  });

  it('layout loads the four font families', () => {
    for (const f of ['Barlow_Condensed', 'Anton', 'Plus_Jakarta_Sans', 'Space_Mono']) {
      expect(layout).toContain(f);
    }
  });

  it('no legacy dark/neon styles remain in src', () => {
    expect(grepTree('src', LEGACY_COLOR_RE)).toEqual([]);
  });
});

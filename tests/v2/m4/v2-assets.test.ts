import { describe, it, expect } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import {
  AVATAR_CLIPS,
  HERO_MODEL_URL,
  AVATAR_MODEL_URLS,
  AVATAR_SEAT_HEIGHT_M,
  LAYOUT_C_SPAWN,
  MUSEUM_LAYOUT_URL,
} from '@/lib/constants/exhibition';
import { inspectGlb } from '../../../scripts/verify-v2-assets.mjs';

function publicPath(url: string): string {
  return path.resolve(process.cwd(), 'public', url.replace(/^\/+/, ''));
}

describe('M4.1 Layout C and rigged avatar GLB assets contract', () => {
  it('defines expected Layout C and avatar constants', () => {
    expect(MUSEUM_LAYOUT_URL).toBe('/models/architecture/museum_layout_c.glb');
    expect(AVATAR_SEAT_HEIGHT_M).toBe(0.45);
    expect(AVATAR_CLIPS).toEqual(['Idle', 'Walk', 'Sitting']);
    expect(LAYOUT_C_SPAWN).toEqual({ position: [0, 1.6, -18], yaw: Math.PI });
  });

  it('verifies museum_layout_c.glb has 32 Slot_Model, 32 Slot_Poster, Nav_Floor, Collider_Wall, Seat_* and <= 15 MB', () => {
    const filePath = publicPath(MUSEUM_LAYOUT_URL);
    expect(statSync(filePath).size).toBeLessThanOrEqual(15 * 1024 * 1024);
    const info = inspectGlb(readFileSync(filePath));

    const slotModels = info.nodeNames.filter((n: string) => /^Slot_Model_\d{2}$/.test(n));
    const slotPosters = info.nodeNames.filter((n: string) => /^Slot_Poster_\d{2}$/.test(n));
    const seats = info.nodeNames.filter((n: string) => n.startsWith('Seat_'));

    expect(slotModels).toHaveLength(32);
    expect(slotPosters).toHaveLength(32);
    expect(info.nodeNames.some((n: string) => n.startsWith('Nav_Floor'))).toBe(true);
    expect(info.nodeNames.some((n: string) => n.startsWith('Collider_Wall'))).toBe(true);
    expect(seats.length).toBeGreaterThanOrEqual(1);
  });

  it.each(Object.entries(AVATAR_MODEL_URLS))(
    'verifies %s avatar has skinCount >= 1, Idle/Walk/Sitting clips and <= 2 MB',
    (_id, url) => {
      const filePath = publicPath(url);
      expect(statSync(filePath).size).toBeLessThanOrEqual(2 * 1024 * 1024);
      const info = inspectGlb(readFileSync(filePath));
      expect(info.skinCount).toBeGreaterThanOrEqual(1);
      expect(info.animationNames).toEqual(expect.arrayContaining(['Idle', 'Walk', 'Sitting']));
    }
  );

  it('verifies the Joseph Plateau hero bust glb (nodes, <= 3 MB)', () => {
    expect(HERO_MODEL_URL).toBe('/models/hero/hero_joseph_plateau.glb');
    const filePath = publicPath(HERO_MODEL_URL);
    expect(statSync(filePath).size).toBeLessThanOrEqual(3 * 1024 * 1024);
    const info = inspectGlb(readFileSync(filePath));
    expect(info.nodeNames).toEqual(
      expect.arrayContaining(['Hero_Joseph_Plateau', 'Joseph_Plateau_Bust', 'Joseph_Socle'])
    );
  });
});

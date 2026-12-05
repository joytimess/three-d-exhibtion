import { describe, expect, it } from 'vitest';
import { MUSEUM_ROOMS } from '@/components/onboarding/MuseumFloorPlan';
import { SLOT_MAP_POSITIONS } from '@/lib/exhibition/slotMap';

describe('slot map positions sit inside their rooms', () => {
  it.each(SLOT_MAP_POSITIONS.map((p, i) => [i + 1, p] as const))('slot %i', (_n, p) => {
    const room = MUSEUM_ROOMS.find((r) => r.name === p.zone);
    expect(room, p.zone).toBeDefined();
    if (!room) return;
    if (room.kind === 'rect') {
      expect(p.x).toBeGreaterThan(room.x);
      expect(p.x).toBeLessThan(room.x + room.w);
      expect(p.y).toBeGreaterThan(room.y);
      expect(p.y).toBeLessThan(room.y + room.h);
    } else {
      const r = room.r;
      expect(Math.hypot(p.x - room.cx, p.y - room.cy)).toBeLessThan(r);
    }
  });
});

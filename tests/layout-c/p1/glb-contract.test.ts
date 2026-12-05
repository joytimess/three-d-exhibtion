import { describe, expect, it } from 'vitest';
import {
  LAYOUT_C_REQUIRED_NODE_NAMES,
  SEAT_NODE_IDS,
  slotNodeName,
} from '@/lib/three/layoutCContract';
import { readGlbJson } from '../helpers/glb';

describe('Layout C GLB contract (file asli)', () => {
  const museum = readGlbJson('public/models/architecture/museum_layout_c.glb');
  const names = museum.nodes.map((n) => n.name);

  it('memuat 80 node kontrak masing-masing tepat sekali', () => {
    // Ruling (ledger plan-01): the contract has 80 node names, not 81.
    // 32 Slot_Model + 32 Slot_Poster + 10 Seat + Nav_Floor + Collider_Wall
    // + 3 Hero + OBJ_Lobby_Directory_Totem = 80.
    expect(LAYOUT_C_REQUIRED_NODE_NAMES).toHaveLength(80);
    for (const n of LAYOUT_C_REQUIRED_NODE_NAMES) {
      expect(names.filter((x) => x === n), n).toHaveLength(1);
    }
  });

  it('tidak membawa lampu live', () => {
    expect(museum.extensionsUsed ?? []).not.toContain('KHR_lights_punctual');
  });

  it('menempatkan kursi di y=0.45, slot model y=1.0, slot poster y=2.025', () => {
    const t = (n: string) =>
      museum.nodes.find((x) => x.name === n)!.translation!;
    for (const id of SEAT_NODE_IDS) expect(t(id)[1]).toBeCloseTo(0.45, 3);
    expect(t('Slot_Model_01')[1]).toBeCloseTo(1.0, 3);
    expect(t('Slot_Poster_32')[1]).toBeCloseTo(2.025, 3);
  });

  it('punya MAT_Directory_Map dengan emissiveTexture', () => {
    const m = museum.materials.find((x) => x.name === 'MAT_Directory_Map');
    expect(m?.emissiveTexture).toBeDefined();
  });

  it.each(['avatar_01_terracotta', 'avatar_02_sage', 'avatar_03_charcoal'])(
    '%s punya clip Idle/Walk/Sitting (case-sensitive) dan skin',
    (id) => {
      const g = readGlbJson(`public/models/avatars/${id}.glb`);
      expect(g.animations.map((a) => a.name).sort()).toEqual([
        'Idle',
        'Sitting',
        'Walk',
      ]);
      expect(g.skins?.length ?? 0).toBeGreaterThanOrEqual(1);
    }
  );

  it('footprint marker: node OBJ_Footprint_Marker, material BLEND', () => {
    const g = readGlbJson('public/models/props/footprint_marker.glb');
    expect(g.nodes.map((n) => n.name)).toContain('OBJ_Footprint_Marker');
    expect(
      g.materials.find((m) => m.name === 'MAT_Footprint_Marker')?.alphaMode
    ).toBe('BLEND');
  });

  it('slotNodeName memformat dua digit dan menolak indeks di luar 0..31', () => {
    expect(slotNodeName('Poster', 4)).toBe('Slot_Poster_05');
    expect(() => slotNodeName('Model', 32)).toThrow(RangeError);
  });
});

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildLayoutCRegistry } from '@/lib/three/layoutCRegistry';
import { makeLayoutCFixture } from '../helpers/layoutFixture';

function expectOk(result: ReturnType<typeof buildLayoutCRegistry>) {
  if (!result.ok) {
    throw new Error(`registry gagal, missing: ${result.missing.join(', ')}`);
  }
  return result.registry;
}

describe('buildLayoutCRegistry', () => {
  it('maps all 80 contract nodes', () => {
    const registry = expectOk(buildLayoutCRegistry(makeLayoutCFixture()));

    expect(registry.slotModels).toHaveLength(32);
    expect(registry.slotModels[4].name).toBe('Slot_Model_05');
    expect(registry.slotPosters).toHaveLength(32);
    expect(Object.keys(registry.seats)).toHaveLength(10);
    expect(registry.seats.Seat_Lounge_01.position[1]).toBeCloseTo(0.45, 6);
    expect(registry.seats.Seat_Lounge_01.nodeYaw).toBeCloseTo(-Math.PI / 2, 5);
    expect(registry.navFloor.name).toBe('Nav_Floor');
    expect(registry.colliderWall.name).toBe('Collider_Wall');
    expect(registry.hero.collider.name).toBe('Hero_Joseph_Plateau_Collider');
    expect(registry.directoryTotem.name).toBe('OBJ_Lobby_Directory_Totem');
    expect(registry.directoryMapMaterial.name).toBe('MAT_Directory_Map');
  });

  it('reports exact missing names', () => {
    const result = buildLayoutCRegistry(
      makeLayoutCFixture({ omit: ['Slot_Poster_07', 'Collider_Wall'] })
    );
    expect(result).toEqual({
      ok: false,
      missing: ['Slot_Poster_07', 'Collider_Wall'],
    });
  });

  it('rejects suffixed duplicates', () => {
    const result = buildLayoutCRegistry(
      makeLayoutCFixture({ rename: { Seat_Lounge_01: 'Seat_Lounge_01_1' } })
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.missing).toContain('Seat_Lounge_01');
  });

  it('finds directory material inside material arrays', () => {
    const registry = expectOk(
      buildLayoutCRegistry(makeLayoutCFixture({ directoryMaterialAsArray: true }))
    );
    expect(registry.directoryMapMaterial.name).toBe('MAT_Directory_Map');
  });

  it('reports missing directory material', () => {
    const result = buildLayoutCRegistry(
      makeLayoutCFixture({ dropDirectoryMaterial: true })
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.missing).toContain('MAT_Directory_Map');
  });

  it('uses world transforms', () => {
    const base = expectOk(buildLayoutCRegistry(makeLayoutCFixture()));
    const wrapper = new THREE.Group();
    wrapper.position.x = 5;
    wrapper.add(makeLayoutCFixture());
    const shifted = expectOk(buildLayoutCRegistry(wrapper));

    expect(shifted.seats.Seat_Courtyard_02.position[0]).toBeCloseTo(
      base.seats.Seat_Courtyard_02.position[0] + 5,
      6
    );
  });
});

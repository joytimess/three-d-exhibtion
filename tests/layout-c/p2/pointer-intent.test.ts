import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  type IntentHit,
  resolvePointerIntent,
} from '@/lib/three/pointerIntent';

function node(
  name: string,
  userData: Record<string, unknown> = {},
  parent?: THREE.Object3D
): THREE.Object3D {
  const o = new THREE.Object3D();
  o.name = name;
  Object.assign(o.userData, userData);
  parent?.add(o);
  return o;
}

function hit(object: THREE.Object3D, x: number, y: number, z: number): IntentHit {
  return { object, point: new THREE.Vector3(x, y, z), distance: 1 };
}

describe('resolvePointerIntent', () => {
  it('seat pick volume wins', () => {
    const pick = node('SeatPick_Seat_Lounge_02', {
      interactable: 'seat',
      seatId: 'Seat_Lounge_02',
    });
    expect(resolvePointerIntent([hit(pick, 0, 0.45, 0)])).toEqual({
      kind: 'seat',
      seatId: 'Seat_Lounge_02',
    });
  });

  it('rejects unknown seat id', () => {
    const bogus = node('SeatPick_x', { interactable: 'seat', seatId: 'Seat_Lounge_09' });
    const floor = node('Nav_Floor');
    // y=0 so the bogus volume is treated as floor-level and passes through.
    expect(
      resolvePointerIntent([hit(bogus, 0, 0, 0), hit(floor, 3, 0, -4)])
    ).toEqual({ kind: 'floor', x: 3, z: -4 });
  });

  it('wood floor visual passes through to Nav_Floor', () => {
    const wood = node('MAT_Wood_Floor_Z1');
    const floor = node('Nav_Floor');
    expect(
      resolvePointerIntent([hit(wood, 1, 0, 1), hit(floor, 3, 0, -4)])
    ).toEqual({ kind: 'floor', x: 3, z: -4 });
  });

  it('wall blocks floor behind it', () => {
    const wall = node('Collider_Wall');
    const floor = node('Nav_Floor');
    expect(
      resolvePointerIntent([hit(wall, 0, 1, -3), hit(floor, 0, 0, -6)])
    ).toEqual({ kind: 'none' });
  });

  it('opaque prop above floor blocks', () => {
    const prop = node('');
    const floor = node('Nav_Floor');
    expect(
      resolvePointerIntent([hit(prop, 0, 0.8, 0), hit(floor, 0, 0, 0)])
    ).toEqual({ kind: 'none' });
  });

  it('booth poster', () => {
    const poster = node('Slot_Poster_03', { interactable: 'poster', boothId: 'b-1' });
    expect(resolvePointerIntent([hit(poster, 0, 2, 0)])).toEqual({
      kind: 'booth',
      boothId: 'b-1',
      target: 'poster',
    });
  });

  it('hero collider', () => {
    const hero = node('Hero_Joseph_Plateau_Collider');
    expect(resolvePointerIntent([hit(hero, 0, 1.5, 14.5)])).toEqual({ kind: 'hero' });
  });

  it('raycastIgnore skipped', () => {
    const marker = node('Footprint_Marker', { raycastIgnore: true });
    const floor = node('Nav_Floor');
    expect(
      resolvePointerIntent([hit(marker, 2, 0.015, -5), hit(floor, 2, 0, -5)])
    ).toEqual({ kind: 'floor', x: 2, z: -5 });
  });

  it('empty hits', () => {
    expect(resolvePointerIntent([])).toEqual({ kind: 'none' });
  });

  it('nearest ancestor interactable wins over child mesh names', () => {
    const group = node('Seat_Courtyard_04', {});
    const child = node('Collider_Wall', {}, group);
    expect(resolvePointerIntent([hit(child, 0, 0.45, 0)])).toEqual({
      kind: 'seat',
      seatId: 'Seat_Courtyard_04',
    });
  });

  it('peeks past a furniture collider to reach an enclosed seat pick volume', () => {
    const wall = node('Collider_Wall');
    const pick = node('SeatPick_Seat_Courtyard_02', {
      interactable: 'seat',
      seatId: 'Seat_Courtyard_02',
    });
    expect(
      resolvePointerIntent([
        { object: wall, point: new THREE.Vector3(0, 0.4, -3.6), distance: 2.0 },
        { object: pick, point: new THREE.Vector3(0, 0.45, -3.87), distance: 2.35 },
      ])
    ).toEqual({ kind: 'seat', seatId: 'Seat_Courtyard_02' });
  });

  it('visual sofa/bench meshes pass through to seat pick volumes inside them', () => {
    const sofa = node('OBJ_Lounge_Sofa_L');
    const pick = node('SeatPick_Seat_Lounge_04', {
      interactable: 'seat',
      seatId: 'Seat_Lounge_04',
    });
    expect(
      resolvePointerIntent([hit(sofa, -16.1, 0.5, -17.5), hit(pick, -16.1, 0.45, -17.9)])
    ).toEqual({ kind: 'seat', seatId: 'Seat_Lounge_04' });
  });

  it('accepts bench seats and Joseph Plateau bust/nameplate clicks', () => {
    const benchPick = node('SeatPick_Seat_Bench_01', {
      interactable: 'seat',
      seatId: 'Seat_Bench_01',
    });
    expect(resolvePointerIntent([hit(benchPick, 18.25, 0.45, -17.84)])).toEqual({
      kind: 'seat',
      seatId: 'Seat_Bench_01',
    });

    const bust = node('Joseph_Plateau_Bust');
    expect(resolvePointerIntent([hit(bust, 0, 1.8, 14.5)])).toEqual({
      kind: 'hero',
    });
  });
});

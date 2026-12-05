import * as THREE from 'three';
import {
  DIRECTORY_MAP_MATERIAL_NAME,
  DIRECTORY_TOTEM_NODE_NAME,
  type GlbSeatNodeId,
  HERO_NODE_NAMES,
  SEAT_NODE_IDS,
  slotNodeName,
} from '@/lib/three/layoutCContract';

export interface LayoutFixtureOptions {
  /** Node names to leave out of the fixture entirely. */
  omit?: string[];
  /** Original node name -> name to give it instead (simulates GLTFLoader suffixing). */
  rename?: Record<string, string>;
  /** Put the directory material inside a multi-material array on the totem. */
  directoryMaterialAsArray?: boolean;
  /** Give the totem a material whose name is not MAT_Directory_Map. */
  dropDirectoryMaterial?: boolean;
}

const SEAT_YAW: Record<GlbSeatNodeId, number> = {
  Seat_Lounge_01: -Math.PI / 2,
  Seat_Lounge_02: -Math.PI / 2,
  Seat_Lounge_03: -Math.PI / 2,
  Seat_Lounge_04: 0,
  Seat_Courtyard_01: 0,
  Seat_Courtyard_02: 0,
  Seat_Courtyard_03: 0,
  Seat_Courtyard_04: 0,
  Seat_Courtyard_05: 0,
  Seat_Courtyard_06: 0,
};

/**
 * Minimal stand-in for museum_layout_c.glb: every contract node exactly once
 * (80 names), with the kinds the registry expects (posters/Nav_Floor/
 * Collider_Wall/hero collider are Mesh; everything else Object3D).
 */
export function makeLayoutCFixture(opts: LayoutFixtureOptions = {}): THREE.Group {
  const omit = new Set(opts.omit ?? []);
  const rename = opts.rename ?? {};
  const root = new THREE.Group();
  root.name = 'Museum_Layout_C_Fixture';

  const add = (name: string, obj: THREE.Object3D) => {
    if (omit.has(name)) return;
    obj.name = rename[name] ?? name;
    root.add(obj);
  };

  for (let i = 0; i < 32; i++) {
    const model = new THREE.Object3D();
    model.position.set(-15.5 + i, 1, -20);
    add(slotNodeName('Model', i), model);

    const poster = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 1.55),
      new THREE.MeshStandardMaterial()
    );
    poster.position.set(-15.5 + i, 2.025, -20.2);
    add(slotNodeName('Poster', i), poster);
  }

  for (const id of SEAT_NODE_IDS) {
    const seat = new THREE.Object3D();
    seat.position.set(SEAT_NODE_IDS.indexOf(id) * 1.5 - 6, 0.45, -8);
    seat.rotation.set(0, SEAT_YAW[id], 0);
    add(id, seat);
  }

  const nav = new THREE.Mesh(
    new THREE.BoxGeometry(24, 0.1, 48),
    new THREE.MeshStandardMaterial()
  );
  nav.position.set(0, -0.05, 0);
  add('Nav_Floor', nav);

  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(24, 5, 0.2),
    new THREE.MeshStandardMaterial()
  );
  wall.position.set(0, 2.5, -24);
  add('Collider_Wall', wall);

  const heroSlot = new THREE.Object3D();
  heroSlot.position.set(0, 1.0, 14.5);
  add(HERO_NODE_NAMES.slot, heroSlot);

  const statue = new THREE.Object3D();
  statue.position.set(0, 1.1, 14.5);
  add(HERO_NODE_NAMES.statue, statue);

  const heroCollider = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 1.6, 0.6),
    new THREE.MeshStandardMaterial()
  );
  heroCollider.position.set(0, 1.9, 14.5);
  add(HERO_NODE_NAMES.collider, heroCollider);

  const totemMaterial: THREE.Material | THREE.Material[] =
    opts.directoryMaterialAsArray && !opts.dropDirectoryMaterial
      ? [
          new THREE.MeshStandardMaterial({ name: 'MAT_Frame' }),
          new THREE.MeshStandardMaterial({ name: DIRECTORY_MAP_MATERIAL_NAME }),
        ]
      : new THREE.MeshStandardMaterial({
          name: opts.dropDirectoryMaterial
            ? 'MAT_Other'
            : DIRECTORY_MAP_MATERIAL_NAME,
        });
  const totem = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2, 0.4), totemMaterial);
  totem.position.set(-20, 1, 2);
  add(DIRECTORY_TOTEM_NODE_NAME, totem);

  return root;
}

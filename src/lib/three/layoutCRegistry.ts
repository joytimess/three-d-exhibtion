import * as THREE from 'three';
import {
  BENCH_SEAT_IDS,
  DIRECTORY_MAP_MATERIAL_NAME,
  DIRECTORY_TOTEM_NODE_NAME,
  HERO_NODE_NAMES,
  LAYOUT_C_REQUIRED_NODE_NAMES,
  SEAT_FURNITURE_NODE_NAMES,
  SEAT_NODE_IDS,
  type BenchSeatNodeId,
  type GlbSeatNodeId,
  type SeatNodeId,
  slotNodeName,
} from '@/lib/three/layoutCContract';

export interface SeatAnchorC {
  id: SeatNodeId;
  /** World position. */
  position: [number, number, number];
  /** Radian, Euler 'YXZ' y of the node's world quaternion. */
  nodeYaw: number;
}

export type SeatAnchorMap = Record<GlbSeatNodeId, SeatAnchorC> &
  Partial<Record<BenchSeatNodeId, SeatAnchorC>>;

export interface LayoutCRegistry {
  slotModels: THREE.Object3D[];
  slotPosters: THREE.Mesh[];
  seats: SeatAnchorMap;
  navFloor: THREE.Mesh;
  colliderWall: THREE.Mesh;
  hero: {
    slot: THREE.Object3D;
    statue: THREE.Object3D;
    collider: THREE.Mesh;
  };
  directoryTotem: THREE.Object3D;
  directoryMapMaterial: THREE.MeshStandardMaterial;
}

export type RegistryBuildResult =
  | { ok: true; registry: LayoutCRegistry }
  | { ok: false; missing: string[] };

/** Names whose contract kind is Mesh; anything else with the name counts as missing. */
const MESH_NAMES = new Set<string>([
  ...Array.from({ length: 32 }, (_, i) => slotNodeName('Poster', i)),
  'Nav_Floor',
  'Collider_Wall',
  HERO_NODE_NAMES.collider,
]);

const REQUIRED_SET = new Set<string>(LAYOUT_C_REQUIRED_NODE_NAMES);
const scratchQuat = new THREE.Quaternion();
const scratchEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const scratchPos = new THREE.Vector3();
const BENCH_SEAT_LOCAL_OFFSETS: readonly [BenchSeatNodeId, number][] = [
  [BENCH_SEAT_IDS[0], -0.42],
  [BENCH_SEAT_IDS[1], 0.42],
];
const BENCH_SEAT_HEIGHT_M = 0.45;

function findDirectoryMaterial(
  totem: THREE.Object3D | undefined
): THREE.MeshStandardMaterial | undefined {
  if (!totem) return undefined;
  let found: THREE.MeshStandardMaterial | undefined;
  totem.traverse((obj) => {
    if (found || !(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (mat && mat.name === DIRECTORY_MAP_MATERIAL_NAME) {
        found = mat as THREE.MeshStandardMaterial;
        return;
      }
    }
  });
  return found;
}

function anchorOf(id: SeatNodeId, obj: THREE.Object3D): SeatAnchorC {
  obj.getWorldPosition(scratchPos);
  obj.getWorldQuaternion(scratchQuat);
  scratchEuler.setFromQuaternion(scratchQuat, 'YXZ');
  return {
    id,
    position: [scratchPos.x, scratchPos.y, scratchPos.z],
    nodeYaw: scratchEuler.y,
  };
}

/**
 * Walk the loaded museum scene once and map every contract node to a typed
 * handle. Matching is exact (`GLTFLoader` suffixes duplicates, e.g. `_1`, so
 * those count as missing rather than being silently accepted).
 */
export function buildLayoutCRegistry(root: THREE.Object3D): RegistryBuildResult {
  root.updateMatrixWorld(true);

  const found = new Map<string, THREE.Object3D>();
  let benchObj: THREE.Object3D | undefined;
  root.traverse((obj) => {
    if (!obj.name) return;
    if (obj.name === SEAT_FURNITURE_NODE_NAMES.bench && !benchObj) {
      benchObj = obj;
    }
    if (!REQUIRED_SET.has(obj.name) || found.has(obj.name)) return;
    found.set(obj.name, obj);
  });

  const directoryMaterial = findDirectoryMaterial(
    found.get(DIRECTORY_TOTEM_NODE_NAME)
  );

  const missing: string[] = [];
  for (const name of LAYOUT_C_REQUIRED_NODE_NAMES) {
    const obj = found.get(name);
    if (!obj || (MESH_NAMES.has(name) && !(obj as THREE.Mesh).isMesh)) {
      missing.push(name);
    }
  }
  if (!directoryMaterial) {
    missing.push(DIRECTORY_MAP_MATERIAL_NAME);
  }
  if (missing.length > 0) {
    return { ok: false, missing };
  }

  const get = (name: string): THREE.Object3D => found.get(name) as THREE.Object3D;

  const seats = {} as SeatAnchorMap;
  for (const id of SEAT_NODE_IDS) {
    seats[id] = anchorOf(id, get(id));
  }

  // Derive two sittable spots on the wooden bench (`OBJ_KaryaSelatan_Bench`)
  // when present in the scene, aligned with its world transform at y = 0.45 m.
  if (benchObj) {
    benchObj.getWorldQuaternion(scratchQuat);
    scratchEuler.setFromQuaternion(scratchQuat, 'YXZ');
    const benchYaw = scratchEuler.y;
    for (const [seatId, localX] of BENCH_SEAT_LOCAL_OFFSETS) {
      scratchPos.set(localX, BENCH_SEAT_HEIGHT_M, 0).applyMatrix4(benchObj.matrixWorld);
      seats[seatId] = {
        id: seatId,
        position: [scratchPos.x, scratchPos.y, scratchPos.z],
        nodeYaw: benchYaw,
      };
    }
  }

  return {
    ok: true,
    registry: {
      slotModels: Array.from({ length: 32 }, (_, i) => get(slotNodeName('Model', i))),
      slotPosters: Array.from(
        { length: 32 },
        (_, i) => get(slotNodeName('Poster', i)) as THREE.Mesh
      ),
      seats,
      navFloor: get('Nav_Floor') as THREE.Mesh,
      colliderWall: get('Collider_Wall') as THREE.Mesh,
      hero: {
        slot: get(HERO_NODE_NAMES.slot),
        statue: get(HERO_NODE_NAMES.statue),
        collider: get(HERO_NODE_NAMES.collider) as THREE.Mesh,
      },
      directoryTotem: get(DIRECTORY_TOTEM_NODE_NAME),
      directoryMapMaterial: directoryMaterial as THREE.MeshStandardMaterial,
    },
  };
}

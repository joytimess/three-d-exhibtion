import * as THREE from 'three';

/**
 * Calibrated realistic-hybrid interior lighting & soft shadows (~45% realistic
 * shadow contrast). Balances Cycles-baked architectural lightmaps with a single
 * soft shadow-casting directional daylight key so props, tree, pedestals,
 * artworks, Joseph Plateau, furniture, and avatars cast grounded soft shadows
 * at stable 60 FPS without any extra real-time point/spot lights.
 */
export const HYBRID_LIGHTING = {
  toneMappingExposure: 1.02,
  environmentIntensity: 0.54,
  roomEnvironmentSigma: 0.04,
  hemisphere: { sky: 0xfff6e8, ground: 0x5d4938, intensity: 0.52 },
  sun: {
    color: 0xfff1d6,
    intensity: 1.55,
    position: [14, 24, 10] as [number, number, number],
  },
  shadow: {
    mapSize: 2048,
    bounds: 26,
    near: 2,
    far: 65,
    bias: -0.0004,
    normalBias: 0.035,
    radius: 3.5,
  },
  bakedEmissiveIntensity: {
    plaster: 0.55,
    woodFloor: 0.72,
    charcoal: 0.62,
    limestone: 0.62,
  },
} as const;

export function applyHybridToneMapping(
  gl: Pick<THREE.WebGLRenderer, 'toneMapping' | 'toneMappingExposure'> & {
    shadowMap?: { enabled: boolean; type: THREE.ShadowMapType };
  }
): void {
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = HYBRID_LIGHTING.toneMappingExposure;
  if (gl.shadowMap) {
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFSoftShadowMap;
  }
}

const NO_SHADOW_NODE_RE =
  /^(Nav_Floor|Collider_Wall|Hero_Joseph_Plateau_Collider|Waypoint_|SeatPick_|Footprint_|Window_Skybox|Shell_.*Glass)/;
const SHELL_ZONE_RE = /^Shell_Zone\d/;
const FLOOR_FLAT_RECEIVE_ONLY_RE = /^(OBJ_Lounge_Rug|Slot_Poster_\d{2})$/;

function isGlassOnlyMaterial(material: THREE.Material | THREE.Material[]): boolean {
  const mats = Array.isArray(material) ? material : [material];
  return mats.length > 0 && mats.every((m) => m?.name === 'MAT_Clear_Glass');
}

function tuneBakedShellMaterial(mat: THREE.Material): void {
  const std = mat as THREE.MeshStandardMaterial;
  if (!std.emissiveMap) return;
  if (/^MAT_Warm_Ivory_Plaster_Z\d/.test(std.name)) {
    std.emissiveIntensity = HYBRID_LIGHTING.bakedEmissiveIntensity.plaster;
  } else if (/^MAT_Wood_Floor_Z\d/.test(std.name)) {
    std.emissiveIntensity = HYBRID_LIGHTING.bakedEmissiveIntensity.woodFloor;
  } else if (/^MAT_Charcoal_Matte_Z\d/.test(std.name)) {
    std.emissiveIntensity = HYBRID_LIGHTING.bakedEmissiveIntensity.charcoal;
  } else if (/^MAT_Limestone_Matte_Z\d/.test(std.name)) {
    std.emissiveIntensity = HYBRID_LIGHTING.bakedEmissiveIntensity.limestone;
  }
}

/**
 * Configures shadow casting/receiving and baked-lightmap balance across the
 * museum scene once on load:
 * - Invisible helpers and window/skylight glass never cast or receive shadows.
 * - Architectural zone shells receive soft shadows while relying on their
 *   baked lightmaps for ceiling/room occlusion (so the roof does not block
 *   interior prop shadows).
 * - Furniture, Courtyard tree, pedestals, frames, plants, doors, and Joseph
 *   Plateau both cast and receive grounded soft shadows.
 */
export function configureMuseumShadowsAndLighting(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;

    const name = mesh.name || '';
    if (NO_SHADOW_NODE_RE.test(name) || isGlassOnlyMaterial(mesh.material)) {
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      return;
    }

    if (SHELL_ZONE_RE.test(name)) {
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (mat) tuneBakedShellMaterial(mat);
      }
      return;
    }

    if (FLOOR_FLAT_RECEIVE_ONLY_RE.test(name)) {
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      return;
    }

    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });
}

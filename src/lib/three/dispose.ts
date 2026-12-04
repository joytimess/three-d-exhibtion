import * as THREE from 'three';

export const MATERIAL_TEXTURE_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'aoMap',
  'lightMap',
  'alphaMap',
  'bumpMap',
  'envMap',
  'displacementMap',
  'specularMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
  'sheenColorMap',
  'sheenRoughnessMap',
  'transmissionMap',
  'thicknessMap',
  'iridescenceMap',
  'iridescenceThicknessMap',
  'anisotropyMap',
  'specularIntensityMap',
  'specularColorMap',
] as const;

export function disposeTexture(texture: THREE.Texture | null | undefined): void {
  if (!texture) {
    return;
  }
  texture.dispose();
}

function disposeSingleMaterial(
  material: THREE.Material,
  disposedTextures: Set<THREE.Texture>
): void {
  const record = material as unknown as Record<string, unknown>;
  for (const key of MATERIAL_TEXTURE_KEYS) {
    const value = record[key];
    if (value instanceof THREE.Texture && !disposedTextures.has(value)) {
      disposedTextures.add(value);
      value.dispose();
    }
  }
  material.dispose();
}

export function disposeMaterial(
  material: THREE.Material | THREE.Material[] | null | undefined,
  disposedTextures: Set<THREE.Texture> = new Set()
): void {
  if (!material) {
    return;
  }
  if (Array.isArray(material)) {
    for (const item of material) {
      disposeSingleMaterial(item, disposedTextures);
    }
    return;
  }
  disposeSingleMaterial(material, disposedTextures);
}

function cloneMaterialWithOwnedTextures(
  material: THREE.Material,
  clonedTextures: Map<THREE.Texture, THREE.Texture>
): THREE.Material {
  const clonedMat = material.clone();
  const record = clonedMat as unknown as Record<string, unknown>;
  for (const key of MATERIAL_TEXTURE_KEYS) {
    const value = record[key];
    if (value instanceof THREE.Texture) {
      let ownedTex = clonedTextures.get(value);
      if (!ownedTex) {
        ownedTex = value.clone();
        ownedTex.needsUpdate = true;
        clonedTextures.set(value, ownedTex);
      }
      record[key] = ownedTex;
    }
  }
  return clonedMat;
}

export function cloneObjectWithOwnedResources(
  source: THREE.Object3D
): THREE.Object3D {
  const cloned = source.clone(true);
  const clonedTextures = new Map<THREE.Texture, THREE.Texture>();

  cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.clone === 'function') {
      mesh.geometry = mesh.geometry.clone();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((mat) =>
          cloneMaterialWithOwnedTextures(mat, clonedTextures)
        );
      } else {
        mesh.material = cloneMaterialWithOwnedTextures(
          mesh.material,
          clonedTextures
        );
      }
    }
  });

  return cloned;
}

export function disposeObject3D(root: THREE.Object3D): void {
  const disposedGeometries = new Set<THREE.BufferGeometry>();
  const disposedMaterials = new Set<THREE.Material>();
  const disposedTextures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const withGeo = obj as unknown as { geometry?: THREE.BufferGeometry };
    if (
      withGeo.geometry &&
      typeof withGeo.geometry.dispose === 'function' &&
      !disposedGeometries.has(withGeo.geometry)
    ) {
      disposedGeometries.add(withGeo.geometry);
      withGeo.geometry.dispose();
    }

    const withMat = obj as unknown as {
      material?: THREE.Material | THREE.Material[];
    };
    if (!withMat.material) {
      return;
    }
    const materials = Array.isArray(withMat.material)
      ? withMat.material
      : [withMat.material];

    for (const mat of materials) {
      if (!disposedMaterials.has(mat)) {
        disposedMaterials.add(mat);
        disposeSingleMaterial(mat, disposedTextures);
      }
    }
  });
}

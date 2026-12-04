import * as THREE from 'three';

const MATERIAL_TEXTURE_KEYS = [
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

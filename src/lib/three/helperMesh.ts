import type * as THREE from 'three';

/**
 * Keep a helper mesh (collision wall, nav floor, hero collider) visible to the
 * Raycaster while drawing nothing. `visible` stays true on purpose: setting it
 * false would also hide the mesh from raycasts.
 */
export function makeInvisibleRaycastable(mesh: THREE.Mesh): void {
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const mat of mats) {
    if (!mat) continue;
    mat.transparent = true;
    mat.opacity = 0;
    mat.depthWrite = false;
    mat.colorWrite = false;
  }
}

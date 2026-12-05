import * as THREE from 'three';
import { POSTER_FRAME_SIZE_M } from '@/lib/three/layoutCContract';

/** Width / height of the poster frame that sits on each Slot_Poster mesh. */
export const POSTER_FRAME_ASPECT = POSTER_FRAME_SIZE_M.width / POSTER_FRAME_SIZE_M.height;

export interface CoverUvTransform {
  repeat: [number, number];
  offset: [number, number];
}

const IDENTITY_UV: CoverUvTransform = { repeat: [1, 1], offset: [0, 0] };

/**
 * UV window that fills the frame with the image, cropping the overflow equally
 * from both sides. Aspects are width / height. Invalid input shows the full image.
 */
export function computeCoverUvTransform(
  imageAspect: number,
  frameAspect: number
): CoverUvTransform {
  if (!(imageAspect > 0) || !(frameAspect > 0)) {
    return IDENTITY_UV;
  }
  if (Math.abs(imageAspect - frameAspect) < 1e-9) {
    return IDENTITY_UV;
  }
  if (imageAspect > frameAspect) {
    const rx = frameAspect / imageAspect;
    return { repeat: [rx, 1], offset: [(1 - rx) / 2, 0] };
  }
  const ry = imageAspect / frameAspect;
  return { repeat: [1, ry], offset: [0, (1 - ry) / 2] };
}

/** glTF UVs: sRGB colour, not flipped, clamped at the edge, cover-cropped to the frame. */
export function configurePosterTexture(tex: THREE.Texture, imageAspect: number): void {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  const { repeat, offset } = computeCoverUvTransform(imageAspect, POSTER_FRAME_ASPECT);
  tex.repeat.set(repeat[0], repeat[1]);
  tex.offset.set(offset[0], offset[1]);
  tex.needsUpdate = true;
}

/**
 * Puts the poster on this mesh alone. The Slot_Poster material is cloned, so the
 * canvas material shared by all 32 posters is unchanged. The returned function
 * restores the canvas and releases only the clone. The texture belongs to the caller.
 */
export function applyPosterTexture(
  mesh: THREE.Mesh,
  tex: THREE.Texture,
  boothId: string
): () => void {
  const source = mesh.material;
  if (Array.isArray(source)) {
    return () => {};
  }

  const clone = source.clone();
  const posterMaterial = clone as THREE.Material & {
    map?: THREE.Texture | null;
    color?: THREE.Color;
  };
  posterMaterial.map = tex;
  if (posterMaterial.color) {
    posterMaterial.color.set('#ffffff');
  }
  clone.needsUpdate = true;

  mesh.material = clone;
  mesh.userData = { ...mesh.userData, interactable: 'poster', boothId };

  return () => {
    mesh.material = source;
    delete mesh.userData.interactable;
    delete mesh.userData.boothId;
    // material.dispose() frees only this material. disposeMaterial would also release
    // the textures the clone shares with the canvas material.
    clone.dispose();
  };
}

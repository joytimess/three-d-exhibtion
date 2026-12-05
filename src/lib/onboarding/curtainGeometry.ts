import * as THREE from 'three';
import { THEME_HEX } from '@/lib/constants/theme';

export interface PleatedCurtainOptions {
  width: number;
  height: number;
  pleats: number;
  depth: number;
  segmentsX: number;
  segmentsY: number;
}

export const DEFAULT_CURTAIN_OPTIONS: PleatedCurtainOptions = {
  width: 4.2,
  height: 6,
  pleats: 9,
  depth: 0.12,
  segmentsX: 96,
  segmentsY: 1,
};

export const CURTAIN_COLOR = '#18171F';
export const CURTAIN_TRIM_COLOR = '#DAED39';
export const CURTAIN_TRIM_HEIGHT = 0.12;

export function createPleatedCurtainGeometry(
  opts: PleatedCurtainOptions = DEFAULT_CURTAIN_OPTIONS
): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(
    opts.width,
    opts.height,
    opts.segmentsX,
    opts.segmentsY
  );
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const u = (position.getX(i) + opts.width / 2) / opts.width;
    position.setZ(i, Math.sin(u * opts.pleats * Math.PI * 2) * opts.depth);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

export interface CurtainResources {
  geometry: THREE.BufferGeometry;
  trimGeometry: THREE.BufferGeometry;
  curtainMaterial: THREE.MeshStandardMaterial;
  trimMaterial: THREE.MeshStandardMaterial;
  corridor: THREE.Group;
  dispose(): void;
}

/** Simple 60-30-10 gallery corridor built from shared box geometries. */
export function createCurtainResources(): CurtainResources {
  const geometry = createPleatedCurtainGeometry();
  const trimGeometry = new THREE.BoxGeometry(
    DEFAULT_CURTAIN_OPTIONS.width,
    CURTAIN_TRIM_HEIGHT,
    DEFAULT_CURTAIN_OPTIONS.depth * 2
  );
  const curtainMaterial = new THREE.MeshStandardMaterial({
    color: CURTAIN_COLOR,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const trimMaterial = new THREE.MeshStandardMaterial({
    color: CURTAIN_TRIM_COLOR,
    roughness: 0.5,
  });

  const wallMaterial = new THREE.MeshStandardMaterial({
    color: THEME_HEX.canvas,
    roughness: 0.95,
  });
  const floorMaterial = new THREE.MeshStandardMaterial({
    color: THEME_HEX.muted,
    roughness: 0.9,
  });
  const frameMaterial = new THREE.MeshStandardMaterial({
    color: THEME_HEX.accent,
    roughness: 0.6,
  });

  const wallGeometry = new THREE.BoxGeometry(0.2, 6, 40);
  const floorGeometry = new THREE.BoxGeometry(8, 0.2, 40);
  const frameGeometry = new THREE.BoxGeometry(0.06, 1.6, 1.2);

  const corridor = new THREE.Group();
  corridor.name = 'OnboardingCorridor';
  const floor = new THREE.Mesh(floorGeometry, floorMaterial);
  floor.position.set(0, -3, -20);
  corridor.add(floor);
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(wallGeometry, wallMaterial);
    wall.position.set(side * 4, 0, -20);
    corridor.add(wall);
    for (let i = 0; i < 6; i += 1) {
      const frame = new THREE.Mesh(frameGeometry, frameMaterial);
      frame.position.set(side * 3.85, 0, -4 - i * 5.5);
      corridor.add(frame);
    }
  }

  const geometries = [
    geometry,
    trimGeometry,
    wallGeometry,
    floorGeometry,
    frameGeometry,
  ];
  const materials = [
    curtainMaterial,
    trimMaterial,
    wallMaterial,
    floorMaterial,
    frameMaterial,
  ];

  return {
    geometry,
    trimGeometry,
    curtainMaterial,
    trimMaterial,
    corridor,
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

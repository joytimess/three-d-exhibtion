import fs from 'node:fs';
import path from 'node:path';

export interface GltfNodeJson {
  name?: string;
  translation?: [number, number, number];
  rotation?: [number, number, number, number];
  scale?: [number, number, number];
  children?: number[];
  mesh?: number;
  skin?: number;
}

export interface GltfMaterialJson {
  name?: string;
  alphaMode?: 'OPAQUE' | 'MASK' | 'BLEND';
  emissiveTexture?: unknown;
  [key: string]: unknown;
}

export interface GltfJson {
  asset: { version: string };
  extensionsUsed?: string[];
  nodes: GltfNodeJson[];
  materials: GltfMaterialJson[];
  skins?: Array<{ name?: string; joints: number[] }>;
  animations: Array<{ name?: string }>;
  [key: string]: unknown;
}

const GLB_MAGIC = 0x46546c67; // 'glTF'
const CHUNK_JSON = 0x4e4f534a; // 'JSON'

/**
 * Read the JSON chunk of a binary glTF (.glb) file located relative to the
 * repository root. Same header/chunk layout as `inspectGlb` in
 * scripts/verify-v2-assets.mjs.
 */
export function readGlbJson(relativePathFromRepoRoot: string): GltfJson {
  const absolute = path.resolve(process.cwd(), relativePathFromRepoRoot);
  const buf = fs.readFileSync(absolute);
  if (buf.length < 20) {
    throw new Error(`GLB too small: ${relativePathFromRepoRoot}`);
  }
  if (buf.readUInt32LE(0) !== GLB_MAGIC) {
    throw new Error(`Not a GLB file: ${relativePathFromRepoRoot}`);
  }
  const jsonLength = buf.readUInt32LE(12);
  const jsonType = buf.readUInt32LE(16);
  if (jsonType !== CHUNK_JSON) {
    throw new Error(`First GLB chunk is not JSON: ${relativePathFromRepoRoot}`);
  }
  const json = buf.subarray(20, 20 + jsonLength).toString('utf8');
  return JSON.parse(json) as GltfJson;
}

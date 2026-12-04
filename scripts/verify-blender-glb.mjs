#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const MAX_ARCH_GLB_BYTES = 8 * 1024 * 1024; // 8 MB hard cap (MASTER_CONTEXT §6)
const GLB_MAGIC = 0x46546c67; // 'glTF' little-endian
const JSON_CHUNK_TYPE = 0x4e4f534a; // 'JSON'

const REQUIRED_SLOTS = [
  'Slot_Model_01',
  'Slot_Model_02',
  'Slot_Model_03',
  'Slot_Model_04',
];
const REQUIRED_POSTERS = [
  'Slot_Poster_01',
  'Slot_Poster_02',
  'Slot_Poster_03',
  'Slot_Poster_04',
];

const MODULES = [
  {
    kind: 'start_lobby',
    file: 'public/models/architecture/start_lobby.glb',
  },
  {
    kind: 'gallery_segment',
    file: 'public/models/architecture/gallery_segment.glb',
  },
  {
    kind: 'end_cap',
    file: 'public/models/architecture/end_cap.glb',
  },
];

function isPrefixedMatch(name, base) {
  return (
    name === base ||
    name.startsWith(`${base}.`) ||
    name.startsWith(`${base}_`)
  );
}

function validateNodeNames(names, kind) {
  const exactSet = new Set(names);
  const hasNavFloor = names.some((n) => isPrefixedMatch(n, 'Nav_Floor'));
  const hasColliderWall = names.some((n) =>
    isPrefixedMatch(n, 'Collider_Wall')
  );
  const hasWaypoint = names.some((n) => n.startsWith('Waypoint_'));
  const missing = [];

  if (kind === 'gallery_segment') {
    for (const s of REQUIRED_SLOTS) {
      if (!exactSet.has(s)) missing.push(s);
    }
    for (const p of REQUIRED_POSTERS) {
      if (!exactSet.has(p)) missing.push(p);
    }
    if (!hasNavFloor) missing.push('Nav_Floor');
    if (!hasColliderWall) missing.push('Collider_Wall');
    if (!hasWaypoint) missing.push('Waypoint_*');
  } else if (kind === 'start_lobby') {
    if (!hasNavFloor) missing.push('Nav_Floor');
    if (!hasColliderWall) missing.push('Collider_Wall');
    if (!hasWaypoint) missing.push('Waypoint_*');
  } else if (kind === 'end_cap') {
    if (!hasColliderWall) missing.push('Collider_Wall');
  }

  return missing;
}

function parseGlbJsonChunk(buffer) {
  if (buffer.length < 20) {
    throw new Error('File too small to be a valid GLB (< 20 bytes)');
  }
  const magic = buffer.readUInt32LE(0);
  if (magic !== GLB_MAGIC) {
    throw new Error(`Invalid GLB magic bytes: 0x${magic.toString(16)}`);
  }
  const version = buffer.readUInt32LE(4);
  if (version !== 2) {
    throw new Error(`Unsupported glTF version: ${version}`);
  }
  const totalLength = buffer.readUInt32LE(8);
  if (totalLength > buffer.length) {
    throw new Error(
      `Truncated GLB: header declares ${totalLength} bytes, got ${buffer.length}`
    );
  }

  const chunkLength = buffer.readUInt32LE(12);
  const chunkType = buffer.readUInt32LE(16);
  if (chunkType !== JSON_CHUNK_TYPE) {
    throw new Error(`First GLB chunk is not JSON (0x${chunkType.toString(16)})`);
  }
  if (20 + chunkLength > buffer.length) {
    throw new Error('Truncated JSON chunk inside GLB');
  }

  const jsonStr = buffer.subarray(20, 20 + chunkLength).toString('utf8');
  return JSON.parse(jsonStr);
}

let allPassed = true;
const cwd = process.cwd();

for (const mod of MODULES) {
  const fullPath = path.resolve(cwd, mod.file);
  if (!fs.existsSync(fullPath)) {
    console.error(`[FAIL] ${mod.kind}: file not found at ${mod.file}`);
    allPassed = false;
    continue;
  }

  const stat = fs.statSync(fullPath);
  if (stat.size > MAX_ARCH_GLB_BYTES) {
    console.error(
      `[FAIL] ${mod.kind}: size ${(stat.size / (1024 * 1024)).toFixed(2)} MB exceeds 8 MB limit`
    );
    allPassed = false;
    continue;
  }

  try {
    const buf = fs.readFileSync(fullPath);
    const gltf = parseGlbJsonChunk(buf);
    const nodeNames = Array.isArray(gltf.nodes)
      ? gltf.nodes.map((n) => n?.name).filter((n) => typeof n === 'string')
      : [];
    const missing = validateNodeNames(nodeNames, mod.kind);
    const meshCount = Array.isArray(gltf.meshes) ? gltf.meshes.length : 0;
    const texCount = Array.isArray(gltf.images) ? gltf.images.length : 0;

    if (missing.length > 0) {
      console.error(
        `[FAIL] ${mod.kind} (${(stat.size / 1024).toFixed(1)} KB): missing required nodes -> ${missing.join(', ')}`
      );
      allPassed = false;
    } else {
      console.log(
        `[PASS] ${mod.kind} (${(stat.size / 1024).toFixed(1)} KB, ${nodeNames.length} nodes, ${meshCount} meshes, ${texCount} embedded textures)`
      );
    }
  } catch (err) {
    console.error(
      `[FAIL] ${mod.kind}: ${err instanceof Error ? err.message : String(err)}`
    );
    allPassed = false;
  }
}

if (!allPassed) {
  process.exit(1);
}
console.log('All 3 Blender architecture GLB modules passed contract validation.');

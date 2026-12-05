import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export function inspectGlb(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (bytes.byteLength < 20) {
    throw new Error('Invalid GLB: file too short');
  }

  const magic = view.getUint32(0, true);
  if (magic !== 0x46546c67) {
    throw new Error('Invalid GLB: bad magic header');
  }

  const jsonChunkLength = view.getUint32(12, true);
  const jsonChunkType = view.getUint32(16, true);
  if (jsonChunkType !== 0x4e4f534a) {
    throw new Error('Invalid GLB: first chunk is not JSON');
  }

  const jsonBytes = bytes.subarray(20, 20 + jsonChunkLength);
  const jsonText = new TextDecoder('utf-8').decode(jsonBytes);
  const gltf = JSON.parse(jsonText);

  const nodeNames = Array.isArray(gltf.nodes)
    ? gltf.nodes.map((n) => (typeof n?.name === 'string' ? n.name : '')).filter(Boolean)
    : [];

  const animationNames = Array.isArray(gltf.animations)
    ? gltf.animations
        .map((a) => (typeof a?.name === 'string' ? a.name : ''))
        .filter(Boolean)
    : [];

  const skinCount = Array.isArray(gltf.skins) ? gltf.skins.length : 0;
  const extensions = Array.isArray(gltf.extensionsUsed) ? gltf.extensionsUsed : [];

  return { nodeNames, animationNames, skinCount, extensions };
}

function verifyLayoutC(filePath) {
  const failures = [];
  const size = statSync(filePath).size;
  if (size > 15 * 1024 * 1024) {
    failures.push(`Layout C exceeds 15 MB (${(size / (1024 * 1024)).toFixed(2)} MB)`);
  }

  const info = inspectGlb(readFileSync(filePath));
  const names = new Set(info.nodeNames);

  for (let i = 1; i <= 32; i += 1) {
    const suffix = String(i).padStart(2, '0');
    if (!names.has(`Slot_Model_${suffix}`)) {
      failures.push(`Missing Slot_Model_${suffix}`);
    }
    if (!names.has(`Slot_Poster_${suffix}`)) {
      failures.push(`Missing Slot_Poster_${suffix}`);
    }
  }

  if (!info.nodeNames.some((n) => n.startsWith('Nav_Floor'))) {
    failures.push('Missing Nav_Floor');
  }
  if (!info.nodeNames.some((n) => n.startsWith('Collider_Wall'))) {
    failures.push('Missing Collider_Wall');
  }
  if (!info.nodeNames.some((n) => n.startsWith('Seat_'))) {
    failures.push('Missing at least 1 Seat_* node');
  }

  return failures;
}

function verifyAvatar(filePath, requiredClips) {
  const failures = [];
  const size = statSync(filePath).size;
  if (size > 2 * 1024 * 1024) {
    failures.push(`Avatar exceeds 2 MB (${(size / (1024 * 1024)).toFixed(2)} MB)`);
  }

  const info = inspectGlb(readFileSync(filePath));
  if (info.skinCount < 1) {
    failures.push('Expected skinCount >= 1');
  }
  for (const clip of requiredClips) {
    if (!info.animationNames.includes(clip)) {
      failures.push(`Missing animation clip "${clip}"`);
    }
  }
  return failures;
}

function main() {
  const root = process.cwd();
  const layoutPath = path.resolve(root, 'public/models/architecture/museum_layout_c.glb');
  const avatars = [
    'public/models/avatars/avatar_01_terracotta.glb',
    'public/models/avatars/avatar_02_sage.glb',
    'public/models/avatars/avatar_03_charcoal.glb',
  ];
  const requiredClips = ['Idle', 'Walk', 'Sitting'];

  let hasError = false;

  const layoutFailures = verifyLayoutC(layoutPath);
  if (layoutFailures.length > 0) {
    hasError = true;
    console.error(`FAIL ${layoutPath}:\n  - ${layoutFailures.join('\n  - ')}`);
  } else {
    console.log(`OK public/models/architecture/museum_layout_c.glb`);
  }

  for (const rel of avatars) {
    const abs = path.resolve(root, rel);
    const failures = verifyAvatar(abs, requiredClips);
    if (failures.length > 0) {
      hasError = true;
      console.error(`FAIL ${rel}:\n  - ${failures.join('\n  - ')}`);
    } else {
      console.log(`OK ${rel}`);
    }
  }

  if (hasError) {
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

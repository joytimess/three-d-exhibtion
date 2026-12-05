import * as THREE from 'three';
import { describe, it, expect, vi } from 'vitest';
import {
  AVATAR_MODEL_URLS,
} from '@/lib/constants/exhibition';
import {
  AVATAR_PRESETS,
  DEFAULT_AVATAR_PRESET_ID,
  resolveAvatarPreset,
} from '@/lib/multiplayer/avatarPresets';
import {
  avatarRootY,
  clipForState,
  stepAvatarTransform,
} from '@/lib/multiplayer/avatarMotion';
import { createAvatarRig } from '@/components/three/RiggedAvatar';
import { grepTree } from '../helpers/grepTree';

function makeSkinnedRigFixture() {
  const root = new THREE.Group();
  const bone = new THREE.Bone();
  bone.name = 'Hips';
  const skeleton = new THREE.Skeleton([bone]);
  const geo = new THREE.BoxGeometry(0.4, 1.6, 0.3);
  const posCount = geo.attributes.position.count;
  const skinIndices = new Uint16Array(posCount * 4);
  const skinWeights = new Float32Array(posCount * 4);
  for (let i = 0; i < posCount; i += 1) {
    skinWeights[i * 4] = 1;
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial());
  mesh.add(bone);
  mesh.bind(skeleton);
  root.add(mesh);

  const makeClip = (name: string) =>
    new THREE.AnimationClip(name, 1, [
      new THREE.VectorKeyframeTrack('Hips.position', [0, 1], [0, 0, 0, 0, 0.1, 0]),
    ]);

  return {
    scene: root,
    clips: [makeClip('Idle'), makeClip('Walk'), makeClip('Sitting')],
  };
}

describe('M4.5 Rigged low-poly GLB avatars', () => {
  it('maps AvatarState to Idle / Walk / Sitting clips and root Y = 0', () => {
    expect(clipForState('idle')).toBe('Idle');
    expect(clipForState('walking')).toBe('Walk');
    expect(clipForState('sitting')).toBe('Sitting');
    expect(avatarRootY('idle')).toBe(0);
    expect(avatarRootY('sitting')).toBe(0);
  });

  it('stepAvatarTransform smoothly lerps position and shortest-angle yaw with clamped delta', () => {
    const step1 = stepAvatarTransform(
      { x: 0, y: 1.6, z: 0, yaw: 0 },
      { x: 10, y: 1.6, z: -10, yaw: Math.PI / 2 },
      0.05
    );
    expect(step1.x).toBeGreaterThan(0);
    expect(step1.x).toBeLessThan(10);
    expect(step1.z).toBeLessThan(0);
    expect(step1.yaw).toBeGreaterThan(0);

    // Shortest angle wrap across +/-PI
    const wrapped = stepAvatarTransform(
      { x: 0, y: 1.6, z: 0, yaw: Math.PI - 0.1 },
      { x: 0, y: 1.6, z: 0, yaw: -Math.PI + 0.1 },
      0.05
    );
    expect(wrapped.yaw).toBeGreaterThan(Math.PI - 0.1);

    // Oversized delta clamped to 0.1s (never overshoots target)
    const clamped = stepAvatarTransform(
      { x: 0, y: 1.6, z: 0, yaw: 0 },
      { x: 5, y: 1.6, z: 0, yaw: 0 },
      10
    );
    expect(clamped.x).toBeLessThan(5);
  });

  it('defines 3 rigged presets with modelUrls and resolves legacy aliases', () => {
    expect(DEFAULT_AVATAR_PRESET_ID).toBe('terracotta');
    expect(AVATAR_PRESETS.map((p) => p.id)).toEqual(['terracotta', 'sage', 'charcoal']);
    expect(AVATAR_PRESETS.map((p) => p.modelUrl)).toEqual([
      AVATAR_MODEL_URLS.terracotta,
      AVATAR_MODEL_URLS.sage,
      AVATAR_MODEL_URLS.charcoal,
    ]);
    expect(resolveAvatarPreset('cyan-explorer').id).toBe('terracotta');
    expect(resolveAvatarPreset('amber-curator').id).toBe('sage');
    expect(resolveAvatarPreset('violet-maker').id).toBe('charcoal');
    expect(resolveAvatarPreset('unknown').id).toBe('terracotta');
  });

  it('createAvatarRig clones independent Skeleton instances, crossfades to Walk, and uncacheRoot on dispose', () => {
    const { scene, clips } = makeSkinnedRigFixture();
    const rigA = createAvatarRig(scene, clips);
    const rigB = createAvatarRig(scene, clips);

    const meshA = rigA.root.getObjectByProperty('type', 'SkinnedMesh') as THREE.SkinnedMesh;
    const meshB = rigB.root.getObjectByProperty('type', 'SkinnedMesh') as THREE.SkinnedMesh;
    expect(meshA.skeleton).not.toBe(meshB.skeleton);

    rigA.play('walking');
    rigA.mixer.update(0.25);
    const walkAction = rigA.mixer.existingAction(clips[1]);
    expect(walkAction?.getEffectiveWeight()).toBeCloseTo(1, 3);

    const uncacheSpy = vi.spyOn(rigA.mixer, 'uncacheRoot');
    rigA.dispose();
    rigB.dispose();
    expect(uncacheSpy).toHaveBeenCalledWith(rigA.root);
  });

  it('removes all primitive CapsuleGeometry and OctahedronGeometry from src', () => {
    expect(grepTree('src', /CapsuleGeometry|OctahedronGeometry/)).toEqual([]);
  });
});

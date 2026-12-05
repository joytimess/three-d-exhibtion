import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

// RiggedAvatar pulls in drei/fiber; only createAvatarRig is under test here.
vi.mock('@react-three/drei', () => ({
  Text: () => null,
  Billboard: ({ children }: { children?: unknown }) => children ?? null,
  useGLTF: Object.assign(() => ({ scene: null, animations: [] }), {
    preload: () => {},
  }),
}));

import { createAvatarRig } from '@/components/three/RiggedAvatar';
import { AVATAR_CROSSFADE_S } from '@/lib/multiplayer/avatarMotion';

/** A skinned rig with one bone named Hips, the root that every clip animates. */
function makeRigScene(): THREE.Group {
  const scene = new THREE.Group();
  const mesh = new THREE.SkinnedMesh(
    new THREE.BoxGeometry(0.2, 1, 0.2),
    new THREE.MeshBasicMaterial()
  );
  const hips = new THREE.Bone();
  hips.name = 'Hips';
  mesh.add(hips);
  mesh.bind(new THREE.Skeleton([hips]));
  scene.add(mesh);
  return scene;
}

function makeClip(name: string): THREE.AnimationClip {
  const track = new THREE.VectorKeyframeTrack(
    'Hips.position',
    [0, 1],
    [0, 0, 0, 0, 0, 0]
  );
  return new THREE.AnimationClip(name, 1, [track]);
}

describe('Plan-03 Task 5: crossFadeFrom 0.25 s state transitions', () => {
  it('the crossfade duration is 0.25 s', () => {
    expect(AVATAR_CROSSFADE_S).toBe(0.25);
  });

  it('clip names are case-sensitive: a lowercase "idle" clip is not mapped', () => {
    const scene = makeRigScene();
    const upper = makeClip('Idle');
    const lower = makeClip('idle');
    const rig = createAvatarRig(scene, [upper, lower]);

    rig.play('idle');

    expect(rig.mixer.existingAction(lower)).toBeNull();
    expect(rig.mixer.existingAction(upper)).not.toBeNull();
  });

  it('half-way through the crossfade both clips weigh about half', () => {
    const scene = makeRigScene();
    const clips = [makeClip('Idle'), makeClip('Walk'), makeClip('Sitting')];
    const rig = createAvatarRig(scene, clips);

    // Literal 0.125 s (half of the planned 0.25 s), so this check moves if the constant does.
    rig.play('walking');
    rig.mixer.update(0.125);

    const walk = rig.mixer.existingAction(clips[1]);
    const idle = rig.mixer.existingAction(clips[0]);
    expect(walk?.getEffectiveWeight()).toBeCloseTo(0.5, 1);
    expect(idle?.getEffectiveWeight()).toBeCloseTo(0.5, 1);
  });

  it('the crossfade is still in progress at 0.22 s and completes by 0.25 s', () => {
    const scene = makeRigScene();
    const clips = [makeClip('Idle'), makeClip('Walk'), makeClip('Sitting')];
    const rig = createAvatarRig(scene, clips);

    rig.play('walking');
    rig.mixer.update(0.22);
    const walk = rig.mixer.existingAction(clips[1]);
    expect(walk?.getEffectiveWeight()).toBeLessThan(0.99);

    rig.mixer.update(0.05);
    const idle = rig.mixer.existingAction(clips[0]);
    expect(walk?.getEffectiveWeight()).toBeCloseTo(1, 3);
    expect(idle?.getEffectiveWeight()).toBeCloseTo(0, 3);
  });

  it('rigs built from the same scene have isolated mixers', () => {
    const scene = makeRigScene();
    const clips = [makeClip('Idle'), makeClip('Walk'), makeClip('Sitting')];
    const rigA = createAvatarRig(scene, clips);
    const rigB = createAvatarRig(scene, clips);

    rigA.play('sitting');
    rigA.mixer.update(0.3);

    const idleB = rigB.mixer.existingAction(clips[0]);
    expect(idleB?.getEffectiveWeight()).toBeCloseTo(1, 3);
  });

  it('recovers cleanly after dispose (StrictMode remount) and animates Idle, Walk, and Sitting', () => {
    const scene = makeRigScene();
    const idle = new THREE.AnimationClip('Idle', 1, [
      new THREE.VectorKeyframeTrack('Hips.position', [0, 1], [0, 0.92, 0, 0, 0.94, 0]),
    ]);
    const walk = new THREE.AnimationClip('Walk', 1, [
      new THREE.VectorKeyframeTrack('Hips.position', [0, 1], [0, 0.86, 0, 0, 0.90, 0]),
    ]);
    const sitting = new THREE.AnimationClip('Sitting', 1, [
      new THREE.VectorKeyframeTrack('Hips.position', [0, 1], [0, 0.55, 0, 0, 0.55, 0]),
    ]);
    const rig = createAvatarRig(scene, [idle, walk, sitting]);
    const hips = rig.root.getObjectByName('Hips') as THREE.Bone;

    // Simulate React StrictMode unmount cleanup followed by remount play.
    rig.dispose();
    expect(() => rig.play('idle')).not.toThrow();
    rig.mixer.update(0.5);
    expect(hips.position.y).toBeCloseTo(0.93, 2);

    expect(() => rig.play('walking')).not.toThrow();
    rig.mixer.update(0.3);
    expect(rig.mixer.existingAction(walk)?.getEffectiveWeight()).toBeCloseTo(1, 2);

    expect(() => rig.play('sitting')).not.toThrow();
    rig.mixer.update(0.3);
    expect(hips.position.y).toBeCloseTo(0.55, 2);
  });
});

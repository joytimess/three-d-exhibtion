import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  GAZE_FUSE_SECONDS,
  advanceGaze,
  createInitialGazeState,
  resolveGazeTargetFromIntersections,
} from '@/lib/vr/gazeEngine';

describe('Phase 4 — Gaze Reticle 1.5s Fuse Engine', () => {
  it('reaches progress 0.5 at 0.75s without triggering', () => {
    expect(GAZE_FUSE_SECONDS).toBe(1.5);
    const initial = createInitialGazeState();

    const step1 = advanceGaze(initial, 'Waypoint_01', 0.75);
    expect(step1.progress).toBeCloseTo(0.5, 5);
    expect(step1.triggeredTargetId).toBeNull();
    expect(step1.state.targetId).toBe('Waypoint_01');
    expect(step1.state.triggered).toBe(false);
  });

  it('triggers once at 1.5s total dwell and prevents double-trigger on continued gaze', () => {
    const initial = createInitialGazeState();
    const step1 = advanceGaze(initial, 'Waypoint_01', 0.75);

    const step2 = advanceGaze(step1.state, 'Waypoint_01', 0.75);
    expect(step2.progress).toBeCloseTo(1, 5);
    expect(step2.triggeredTargetId).toBe('Waypoint_01');
    expect(step2.state.triggered).toBe(true);

    // Continuing to gaze at the same target (+0.5s) MUST NOT double-trigger
    const step3 = advanceGaze(step2.state, 'Waypoint_01', 0.5);
    expect(step3.progress).toBeCloseTo(1, 5);
    expect(step3.triggeredTargetId).toBeNull();
    expect(step3.state.triggered).toBe(true);
  });

  it('resets elapsedSeconds and triggered when looking away or switching target', () => {
    const initial = createInitialGazeState();
    const triggered = advanceGaze(initial, 'Waypoint_01', 1.5);
    expect(triggered.triggeredTargetId).toBe('Waypoint_01');
    expect(triggered.state.triggered).toBe(true);

    // Looking away to empty space (null) resets cleanly
    const away = advanceGaze(triggered.state, null, 0.016);
    expect(away.state.targetId).toBeNull();
    expect(away.state.elapsedSeconds).toBe(0);
    expect(away.state.triggered).toBe(false);
    expect(away.progress).toBe(0);
    expect(away.triggeredTargetId).toBeNull();

    // Switching directly from triggered target to a new target resets and starts fresh
    const switched = advanceGaze(triggered.state, 'Waypoint_02', 0);
    expect(switched.state.targetId).toBe('Waypoint_02');
    expect(switched.state.elapsedSeconds).toBe(0);
    expect(switched.state.triggered).toBe(false);
    expect(switched.progress).toBe(0);
    expect(switched.triggeredTargetId).toBeNull();
  });

  it('resolves Seat_XX over child Collider_Wall, BoothSlot userData.boothId, VrBtn_*, and blocks gaze through walls', () => {
    // 1. Greybox Seat_01 wrapping Collider_Wall child
    const seatGroup = new THREE.Group();
    seatGroup.name = 'Seat_01';
    const seatMesh = new THREE.Mesh();
    seatMesh.name = 'Collider_Wall';
    seatGroup.add(seatMesh);

    const seatHit = resolveGazeTargetFromIntersections([
      { object: seatMesh, distance: 2.0 },
    ]);
    expect(seatHit?.targetId).toBe('Seat_01');
    expect(seatHit?.object).toBe(seatGroup);

    // 2. BoothSlot poster with nested mesh sharing Slot_Poster_01 name and parent userData.boothId
    const posterGroup = new THREE.Group();
    posterGroup.name = 'Slot_Poster_01';
    posterGroup.userData = { boothId: 'booth-abc', interactable: 'poster' };
    const posterMesh = new THREE.Mesh();
    posterMesh.name = 'Slot_Poster_01';
    posterGroup.add(posterMesh);

    const posterHit = resolveGazeTargetFromIntersections([
      { object: posterMesh, distance: 2.5 },
    ]);
    expect(posterHit?.targetId).toBe('Slot_Poster:booth-abc');

    // 3. VR button via userData.gazeTargetId
    const btnMesh = new THREE.Mesh();
    btnMesh.name = 'Panel_Button';
    btnMesh.userData = { gazeTargetId: 'VrBtn_RpmPlus' };
    const btnHit = resolveGazeTargetFromIntersections([
      { object: btnMesh, distance: 1.8 },
    ]);
    expect(btnHit?.targetId).toBe('VrBtn_RpmPlus');

    // 4. Wall closer than waypoint blocks gaze-through-wall
    const wall = new THREE.Mesh();
    wall.name = 'Collider_Wall';
    const wp = new THREE.Mesh();
    wp.name = 'Waypoint_02';
    const blocked = resolveGazeTargetFromIntersections([
      { object: wall, distance: 1.5 },
      { object: wp, distance: 4.0 },
    ]);
    expect(blocked).toBeNull();

    // 5. Ignores reticle and comfort-fade meshes in front of targets
    const reticleGroup = new THREE.Group();
    reticleGroup.name = 'Vr_Gaze_Reticle';
    const reticleDot = new THREE.Mesh();
    reticleGroup.add(reticleDot);
    const throughReticle = resolveGazeTargetFromIntersections([
      { object: reticleDot, distance: 1.2 },
      { object: wp, distance: 3.5 },
    ]);
    expect(throughReticle?.targetId).toBe('Waypoint_02');
  });
});

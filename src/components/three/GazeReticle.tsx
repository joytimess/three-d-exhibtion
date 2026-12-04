'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { clampFrameDelta } from '@/lib/three/rpm';
import {
  GAZE_FUSE_SECONDS,
  advanceGazeInto,
  createInitialGazeState,
  findClosestGazeHit,
  type GazeStepResult,
  type MutableGazeHit,
} from '@/lib/vr/gazeEngine';

export interface GazeReticleProps {
  active: boolean;
  onTriggerTarget: (targetId: string, object: THREE.Object3D) => void;
}

interface ReticleResources {
  dotGeo: THREE.CircleGeometry;
  bgRingGeo: THREE.RingGeometry;
  progressRingGeo: THREE.RingGeometry;
  dotMat: THREE.MeshBasicMaterial;
  bgRingMat: THREE.MeshBasicMaterial;
  progressRingMat: THREE.MeshBasicMaterial;
}

const RETICLE_DISTANCE = 1.2;
const IDLE_COLOR = new THREE.Color('#f8fafc');
const HOVER_COLOR = new THREE.Color('#38bdf8');
const TRIGGERED_COLOR = new THREE.Color('#34d399');

function GazeReticleActive({
  onTriggerTarget,
}: {
  onTriggerTarget: (targetId: string, object: THREE.Object3D) => void;
}): React.JSX.Element | null {
  const onTriggerRef = useRef(onTriggerTarget);
  onTriggerRef.current = onTriggerTarget;

  const groupRef = useRef<THREE.Group>(null);
  const progressRingRef = useRef<THREE.Mesh>(null);
  const [resources, setResources] = useState<ReticleResources | null>(null);
  const resourcesRef = useRef<ReticleResources | null>(null);
  resourcesRef.current = resources;

  // StrictMode-safe GPU resource allocation & disposal
  useEffect(() => {
    const created: ReticleResources = {
      dotGeo: new THREE.CircleGeometry(0.01, 16),
      bgRingGeo: new THREE.RingGeometry(0.022, 0.03, 32),
      progressRingGeo: new THREE.RingGeometry(0.016, 0.034, 32),
      dotMat: new THREE.MeshBasicMaterial({
        color: '#f8fafc',
        transparent: true,
        opacity: 0.9,
        depthTest: false,
        depthWrite: false,
      }),
      bgRingMat: new THREE.MeshBasicMaterial({
        color: '#94a3b8',
        transparent: true,
        opacity: 0.45,
        depthTest: false,
        depthWrite: false,
      }),
      progressRingMat: new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.9,
        depthTest: false,
        depthWrite: false,
      }),
    };
    setResources(created);

    return () => {
      created.dotGeo.dispose();
      created.bgRingGeo.dispose();
      created.progressRingGeo.dispose();
      created.dotMat.dispose();
      created.bgRingMat.dispose();
      created.progressRingMat.dispose();
    };
  }, []);

  // Pre-allocated scratch objects for zero heap allocation inside useFrame
  const scratch = useMemo(
    () => ({
      raycaster: new THREE.Raycaster(),
      centerNdc: new THREE.Vector2(0, 0),
      forward: new THREE.Vector3(),
      intersections: [] as THREE.Intersection[],
      hit: { targetId: null, object: null } satisfies MutableGazeHit,
      gazeState: createInitialGazeState(),
      stepResult: {
        state: createInitialGazeState(),
        progress: 0,
        triggeredTargetId: null,
      } satisfies GazeStepResult,
    }),
    []
  );

  // Reset gaze state on unmount
  useEffect(() => {
    return () => {
      scratch.gazeState.targetId = null;
      scratch.gazeState.elapsedSeconds = 0;
      scratch.gazeState.triggered = false;
    };
  }, [scratch]);

  useFrame(({ camera, scene }, rawDelta) => {
    const dt = clampFrameDelta(rawDelta);

    // 1. Lock reticle 1.2m directly in front of camera so both stereo eyes converge on it
    const reticleGroup = groupRef.current;
    if (reticleGroup && reticleGroup.position && reticleGroup.quaternion) {
      scratch.forward
        .set(0, 0, -RETICLE_DISTANCE)
        .applyQuaternion(camera.quaternion);
      reticleGroup.position.copy(camera.position).add(scratch.forward);
      reticleGroup.quaternion.copy(camera.quaternion);
    }

    // 2. Raycast from screen center (0, 0) using reused buffer
    scratch.intersections.length = 0;
    scratch.raycaster.setFromCamera(scratch.centerNdc, camera);
    scratch.raycaster.intersectObjects(
      scene.children,
      true,
      scratch.intersections
    );

    findClosestGazeHit(scratch.intersections, scratch.hit);

    // 3. Advance 1.5s fuse timer in place (zero allocations)
    advanceGazeInto(
      scratch.stepResult,
      scratch.gazeState,
      scratch.hit.targetId,
      dt,
      GAZE_FUSE_SECONDS
    );

    scratch.gazeState.targetId = scratch.stepResult.state.targetId;
    scratch.gazeState.elapsedSeconds = scratch.stepResult.state.elapsedSeconds;
    scratch.gazeState.triggered = scratch.stepResult.state.triggered;

    // 4. Update reticle visual feedback via ref mutation (zero setState)
    const res = resourcesRef.current;
    const progressRing = progressRingRef.current;
    if (res && progressRing) {
      const progress = scratch.stepResult.progress;
      const hasTarget = scratch.hit.targetId !== null;

      if (scratch.gazeState.triggered) {
        res.dotMat.color.copy(TRIGGERED_COLOR);
        res.progressRingMat.color.copy(TRIGGERED_COLOR);
      } else if (hasTarget) {
        res.dotMat.color.copy(HOVER_COLOR);
        res.progressRingMat.color.copy(HOVER_COLOR);
      } else {
        res.dotMat.color.copy(IDLE_COLOR);
        res.progressRingMat.color.copy(HOVER_COLOR);
      }

      progressRing.visible = progress > 0.001;
      if (progressRing.scale && typeof progressRing.scale.setScalar === 'function') {
        const ringScale = 0.25 + progress * 0.75;
        progressRing.scale.setScalar(ringScale);
      }
      res.progressRingMat.opacity = 0.35 + progress * 0.65;
    }

    // 5. Fire callback once per dwell when fuse completes
    if (scratch.stepResult.triggeredTargetId && scratch.hit.object) {
      onTriggerRef.current(
        scratch.stepResult.triggeredTargetId,
        scratch.hit.object
      );
    }
  });

  if (!resources) {
    return null;
  }

  return (
    <group
      ref={groupRef}
      name="Vr_Gaze_Reticle"
      userData={{ ignoreGaze: true }}
    >
      <mesh
        name="Vr_Gaze_Reticle_Dot"
        args={[resources.dotGeo, resources.dotMat]}
        renderOrder={999}
        frustumCulled={false}
        dispose={null}
      />
      <mesh
        name="Vr_Gaze_Reticle_BgRing"
        args={[resources.bgRingGeo, resources.bgRingMat]}
        renderOrder={998}
        frustumCulled={false}
        dispose={null}
      />
      <mesh
        ref={progressRingRef}
        name="Vr_Gaze_Reticle_Progress"
        args={[resources.progressRingGeo, resources.progressRingMat]}
        visible={false}
        renderOrder={999}
        frustumCulled={false}
        dispose={null}
      />
    </group>
  );
}

export function GazeReticle({
  active,
  onTriggerTarget,
}: GazeReticleProps): React.JSX.Element | null {
  if (!active) {
    return null;
  }
  return <GazeReticleActive onTriggerTarget={onTriggerTarget} />;
}

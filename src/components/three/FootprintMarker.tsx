'use client';

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { FOOTPRINT_MARKER_URL } from '@/lib/constants/exhibition';
import {
  type LocomotionState,
  isMarkerVisible,
} from '@/lib/three/locomotionMachine';
import { useLocomotionStore } from '@/stores/locomotionStore';

/**
 * Wrap a clone of the marker asset so it can never block a pick: every mesh
 * ignores raycasts and is flagged for NonVrControls' intent resolver (PRD FR-02).
 */
export function buildFootprintMarkerRoot(source: THREE.Object3D): THREE.Group {
  const root = new THREE.Group();
  root.name = 'Footprint_Marker_Root';
  const clone = source.clone(true);
  clone.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.raycast = () => {};
      obj.userData = { ...obj.userData, raycastIgnore: true };
      obj.renderOrder = 1;
    }
  });
  root.add(clone);
  return root;
}

/** Position at the auto-walk target, visible only while walking to it. */
export function applyFootprintState(root: THREE.Object3D, s: LocomotionState): void {
  root.position.set(s.target?.x ?? 0, 0, s.target?.z ?? 0);
  root.visible = isMarkerVisible(s);
}

/**
 * Store-driven marker. It subscribes to the locomotion store and writes the
 * object directly, so no React render happens per frame (plan-02 Task 7).
 */
export function FootprintMarker() {
  const { scene } = useGLTF(FOOTPRINT_MARKER_URL);
  const root = useMemo(() => buildFootprintMarkerRoot(scene), [scene]);

  useEffect(() => {
    applyFootprintState(root, useLocomotionStore.getState());
    return useLocomotionStore.subscribe((state) => {
      applyFootprintState(root, state);
    });
  }, [root]);

  return <primitive object={root} />;
}

useGLTF.preload(FOOTPRINT_MARKER_URL);

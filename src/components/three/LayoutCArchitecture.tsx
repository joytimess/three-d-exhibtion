'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { MUSEUM_LAYOUT_URL } from '@/lib/constants/exhibition';
import { isColliderWallNodeName } from '@/lib/three/blenderContract';
import { disposeObject3D } from '@/lib/three/dispose';
import { makeInvisibleRaycastable } from '@/lib/three/helperMesh';
import {
  buildRuntimeWaypoints,
  extractLayoutCAnchors,
} from '@/lib/three/layoutC';
import { buildLayoutCRegistry } from '@/lib/three/layoutCRegistry';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import { KioskMapBlink } from './KioskMapBlink';

export function LayoutCArchitecture(): React.JSX.Element {
  const { scene } = useGLTF(MUSEUM_LAYOUT_URL);
  const setLayoutAnchors = useExhibitionStore((s) => s.setLayoutAnchors);
  const setLayoutRegistry = useExhibitionStore((s) => s.setLayoutRegistry);
  const setLayoutContractMissing = useExhibitionStore(
    (s) => s.setLayoutContractMissing
  );
  const loggedMissingFor = useRef<THREE.Object3D | null>(null);

  const { slots, walkBounds, waypoints, registry, missing } = useMemo(() => {
    // Keep Collider_Wall invisible visually while remaining raycastable for collision
    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && isColliderWallNodeName(mesh.name)) {
        makeInvisibleRaycastable(mesh);
      }
    });

    const built = buildLayoutCRegistry(scene);
    if (built.ok) {
      makeInvisibleRaycastable(built.registry.navFloor);
      makeInvisibleRaycastable(built.registry.colliderWall);
      makeInvisibleRaycastable(built.registry.hero.collider);
      built.registry.hero.collider.userData.interactable = 'hero';
    }

    const extracted = extractLayoutCAnchors(scene);
    return {
      slots: extracted.slots,
      walkBounds: extracted.walkBounds,
      waypoints: buildRuntimeWaypoints(extracted.slots),
      registry: built.ok ? built.registry : null,
      missing: built.ok ? [] : built.missing,
    };
  }, [scene]);

  useEffect(() => {
    setLayoutAnchors(slots, walkBounds);
  }, [slots, walkBounds, setLayoutAnchors]);

  useEffect(() => {
    setLayoutRegistry(registry);
    setLayoutContractMissing(missing);
    if (missing.length > 0 && loggedMissingFor.current !== scene) {
      loggedMissingFor.current = scene;
      console.error(
        `[LayoutC] Node kontrak hilang di museum_layout_c.glb: ${missing.join(', ')}`
      );
    }
    return () => {
      setLayoutRegistry(null);
      setLayoutContractMissing([]);
    };
  }, [
    scene,
    registry,
    missing,
    setLayoutRegistry,
    setLayoutContractMissing,
  ]);

  useEffect(() => {
    const cachedScene = scene;
    return () => {
      disposeObject3D(cachedScene);
      useGLTF.clear(MUSEUM_LAYOUT_URL);
    };
  }, [scene]);

  return (
    <group name="Museum_Layout_C_Root">
      <primitive object={scene} />

      {waypoints.map((wp) => (
        <mesh
          key={wp.name}
          name={wp.name}
          position={wp.position}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <circleGeometry args={[0.3, 16]} />
          <meshBasicMaterial
            transparent
            opacity={0}
            depthWrite={false}
            colorWrite={false}
          />
        </mesh>
      ))}

      {registry && <KioskMapBlink material={registry.directoryMapMaterial} />}
    </group>
  );
}

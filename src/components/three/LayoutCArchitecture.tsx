'use client';

import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { MUSEUM_LAYOUT_URL } from '@/lib/constants/exhibition';
import { isColliderWallNodeName } from '@/lib/three/blenderContract';
import { disposeObject3D } from '@/lib/three/dispose';
import {
  buildRuntimeWaypoints,
  extractLayoutCAnchors,
} from '@/lib/three/layoutC';
import { useExhibitionStore } from '@/stores/exhibitionStore';

export function LayoutCArchitecture(): React.JSX.Element {
  const { scene } = useGLTF(MUSEUM_LAYOUT_URL);
  const setLayoutAnchors = useExhibitionStore((s) => s.setLayoutAnchors);

  const { slots, walkBounds, waypoints } = useMemo(() => {
    // Keep Collider_Wall invisible visually while remaining raycastable for collision
    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && isColliderWallNodeName(mesh.name)) {
        const mats = Array.isArray(mesh.material)
          ? mesh.material
          : [mesh.material];
        for (const mat of mats) {
          if (mat) {
            mat.transparent = true;
            mat.opacity = 0;
            mat.depthWrite = false;
            mat.colorWrite = false;
          }
        }
      }
    });

    const extracted = extractLayoutCAnchors(scene);
    return {
      slots: extracted.slots,
      walkBounds: extracted.walkBounds,
      waypoints: buildRuntimeWaypoints(extracted.slots),
    };
  }, [scene]);

  useEffect(() => {
    setLayoutAnchors(slots, walkBounds);
  }, [slots, walkBounds, setLayoutAnchors]);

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
    </group>
  );
}

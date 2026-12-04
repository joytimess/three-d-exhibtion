'use client';

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import {
  BLENDER_NODE_NAMES,
  STANDING_EYE_HEIGHT,
} from '@/lib/constants/exhibition';
import {
  isColliderWallNodeName,
  isNavFloorNodeName,
} from '@/lib/three/blenderContract';
import {
  resolveWalkClickTarget,
  type RayHitInfo,
} from '@/lib/three/navigation';
import { findSeatAnchor, resolveSeatClickHit } from '@/lib/three/sofa';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';

export interface SofaInteractionProps {
  enabled?: boolean;
  onSit: (
    seatId: string,
    pose: { position: [number, number, number]; yaw: number }
  ) => void;
  onStand: () => void;
}

const DRAG_THRESHOLD_PX = 6;

function resolveNavigationNodeName(obj: THREE.Object3D): string {
  const seatAnchor = findSeatAnchor(obj);
  if (seatAnchor) {
    return seatAnchor.name;
  }
  let cursor: THREE.Object3D | null = obj;
  while (cursor) {
    const name = cursor.name;
    if (
      isColliderWallNodeName(name) ||
      isNavFloorNodeName(name) ||
      name === 'Gallery_Sofa_Visual' ||
      name.startsWith(BLENDER_NODE_NAMES.waypointPrefix) ||
      name.startsWith('Slot_Model_') ||
      name.startsWith('Slot_Poster_')
    ) {
      return name;
    }
    cursor = cursor.parent;
  }
  return obj.name;
}

export function SofaInteraction({
  enabled = true,
  onSit,
  onStand,
}: SofaInteractionProps): null {
  const { camera, gl, scene } = useThree();

  const onSitRef = useRef(onSit);
  onSitRef.current = onSit;
  const onStandRef = useRef(onStand);
  onStandRef.current = onStand;

  const pointerDownRef = useRef(false);
  const movedRef = useRef(false);
  const downPosRef = useRef({ x: 0, y: 0 });

  const scratch = useMemo(
    () => ({
      raycaster: new THREE.Raycaster(),
      ndc: new THREE.Vector2(),
      hitsBuffer: [] as RayHitInfo[],
    }),
    []
  );

  useEffect(() => {
    const domElement = gl.domElement;
    if (!enabled || !domElement) {
      pointerDownRef.current = false;
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) {
        return;
      }
      pointerDownRef.current = true;
      movedRef.current = false;
      downPosRef.current = { x: event.clientX, y: event.clientY };
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!pointerDownRef.current || movedRef.current) {
        return;
      }
      const dx = event.clientX - downPosRef.current.x;
      const dy = event.clientY - downPosRef.current.y;
      if (Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
        movedRef.current = true;
      }
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (!pointerDownRef.current) {
        return;
      }
      pointerDownRef.current = false;

      if (movedRef.current) {
        return;
      }

      const rect = domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }

      scratch.ndc.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1
      );
      scratch.raycaster.setFromCamera(scratch.ndc, camera);
      const intersections = scratch.raycaster.intersectObjects(
        scene.children,
        true
      );

      const seatHit = resolveSeatClickHit(intersections);
      if (seatHit) {
        useMultiplayerStore.getState().setLocalState('sitting', seatHit.seatId);
        onSitRef.current(seatHit.seatId, {
          position: seatHit.position,
          yaw: seatHit.yaw,
        });
        return;
      }

      const mpState = useMultiplayerStore.getState();
      if (mpState.localPlayer?.state === 'sitting') {
        scratch.hitsBuffer.length = 0;
        for (let i = 0; i < intersections.length; i++) {
          const hit = intersections[i];
          scratch.hitsBuffer.push({
            objectName: resolveNavigationNodeName(hit.object),
            point: hit.point,
            distance: hit.distance,
          });
        }

        const segmentCount = useExhibitionStore.getState().segmentCount;
        const walkTarget = resolveWalkClickTarget(
          scratch.hitsBuffer,
          segmentCount,
          STANDING_EYE_HEIGHT
        );
        if (walkTarget) {
          mpState.setLocalState('idle', null);
          onStandRef.current();
        }
      }
    };

    const handlePointerCancel = () => {
      pointerDownRef.current = false;
    };

    domElement.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);

    return () => {
      domElement.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [enabled, gl, camera, scene, scratch]);

  return null;
}

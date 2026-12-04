'use client';

import React, {
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { Text } from '@react-three/drei';
import {
  BLENDER_NODE_NAMES,
  BOOTHS_PER_SEGMENT,
  PEDESTAL_HEIGHT,
  SEGMENT_HEIGHT,
  SEGMENT_LENGTH,
  SEGMENT_WIDTH,
} from '@/lib/constants/exhibition';
import {
  calculateBoothTransform,
  calculateEndCapZ,
} from '@/lib/three/layout';

export interface SegmentWaypoint {
  id: string;
  position: [number, number, number];
  segmentIndex: number;
}

export interface SegmentSeat {
  id: string;
  position: [number, number, number];
  rotationY: number;
  segmentIndex: number;
}

export interface GreyboxArchitectureProps {
  segmentCount: number;
  approvedCount: number;
}

interface SharedArchitectureResources {
  floorGeo: THREE.BoxGeometry;
  ceilingGeo: THREE.BoxGeometry;
  wallGeo: THREE.BoxGeometry;
  pedestalGeo: THREE.BoxGeometry;
  posterFrameGeo: THREE.BoxGeometry;
  floorMat: THREE.MeshStandardMaterial;
  ceilingMat: THREE.MeshStandardMaterial;
  wallMat: THREE.MeshStandardMaterial;
  pedestalMat: THREE.MeshStandardMaterial;
  posterFrameMat: THREE.MeshStandardMaterial;
}

const LOBBY_LENGTH = 8;
const WALL_THICKNESS = 0.2;
const SLAB_THICKNESS = 0.1;
const PEDESTAL_FOOTPRINT = 1.2;
const POSTER_FRAME_WIDTH = 1.8;
const POSTER_FRAME_HEIGHT = 2.2;
const POSTER_FRAME_DEPTH = 0.08;
const POSTER_WALL_X = SEGMENT_WIDTH / 2 - WALL_THICKNESS / 2 - 0.05;

function createSharedResources(): SharedArchitectureResources {
  return {
    floorGeo: new THREE.BoxGeometry(
      SEGMENT_WIDTH,
      SLAB_THICKNESS,
      SEGMENT_LENGTH
    ),
    ceilingGeo: new THREE.BoxGeometry(
      SEGMENT_WIDTH,
      SLAB_THICKNESS,
      SEGMENT_LENGTH
    ),
    wallGeo: new THREE.BoxGeometry(
      WALL_THICKNESS,
      SEGMENT_HEIGHT,
      SEGMENT_LENGTH
    ),
    pedestalGeo: new THREE.BoxGeometry(
      PEDESTAL_FOOTPRINT,
      PEDESTAL_HEIGHT,
      PEDESTAL_FOOTPRINT
    ),
    posterFrameGeo: new THREE.BoxGeometry(
      POSTER_FRAME_DEPTH,
      POSTER_FRAME_HEIGHT,
      POSTER_FRAME_WIDTH
    ),
    floorMat: new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.85,
      metalness: 0.05,
    }),
    ceilingMat: new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.9,
      metalness: 0.05,
    }),
    wallMat: new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.8,
      metalness: 0.05,
    }),
    pedestalMat: new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.5,
      metalness: 0.15,
    }),
    posterFrameMat: new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.6,
      metalness: 0.2,
    }),
  };
}

function disposeSharedResources(res: SharedArchitectureResources): void {
  res.floorGeo.dispose();
  res.ceilingGeo.dispose();
  res.wallGeo.dispose();
  res.pedestalGeo.dispose();
  res.posterFrameGeo.dispose();
  res.floorMat.dispose();
  res.ceilingMat.dispose();
  res.wallMat.dispose();
  res.pedestalMat.dispose();
  res.posterFrameMat.dispose();
}

export function buildArchitectureAnchors(segmentCount: number): {
  endCapZ: number;
  waypoints: SegmentWaypoint[];
  seats: SegmentSeat[];
} {
  const safeSegments = Number.isFinite(segmentCount)
    ? Math.max(1, Math.floor(segmentCount))
    : 1;
  const endCapZ = calculateEndCapZ(safeSegments);

  const waypoints: SegmentWaypoint[] = [];
  const seats: SegmentSeat[] = [];

  let wpCounter = 1;
  let seatCounter = 1;

  for (let s = 0; s < safeSegments; s++) {
    const frontZ = -(s * SEGMENT_LENGTH + 3);
    const backZ = -(s * SEGMENT_LENGTH + 9);
    const midZ = -(s * SEGMENT_LENGTH + 6);

    waypoints.push({
      id: `${BLENDER_NODE_NAMES.waypointPrefix}${String(wpCounter++).padStart(2, '0')}`,
      position: [0, 0.02, frontZ],
      segmentIndex: s,
    });
    waypoints.push({
      id: `${BLENDER_NODE_NAMES.waypointPrefix}${String(wpCounter++).padStart(2, '0')}`,
      position: [0, 0.02, backZ],
      segmentIndex: s,
    });

    seats.push({
      id: `${BLENDER_NODE_NAMES.seatPrefix}${String(seatCounter++).padStart(2, '0')}`,
      position: [0, 0, midZ],
      rotationY: 0,
      segmentIndex: s,
    });
  }

  return { endCapZ, waypoints, seats };
}

export function GreyboxArchitecture({
  segmentCount,
  approvedCount,
}: GreyboxArchitectureProps): React.JSX.Element {
  const safeSegments = Number.isFinite(segmentCount)
    ? Math.max(1, Math.floor(segmentCount))
    : 1;

  const anchors = useMemo(
    () => buildArchitectureAnchors(safeSegments),
    [safeSegments]
  );

  const floorsRef = useRef<THREE.InstancedMesh>(null);
  const ceilingsRef = useRef<THREE.InstancedMesh>(null);
  const wallsRef = useRef<THREE.InstancedMesh>(null);
  const pedestalsRef = useRef<THREE.InstancedMesh>(null);
  const posterFramesRef = useRef<THREE.InstancedMesh>(null);

  const [resources, setResources] =
    useState<SharedArchitectureResources | null>(null);

  // Create and dispose shared InstancedMesh geometry/materials inside useEffect
  // so React.StrictMode simulated remount creates fresh live GPU resources cleanly.
  useEffect(() => {
    const created = createSharedResources();
    setResources(created);

    return () => {
      disposeSharedResources(created);
    };
  }, []);

  useLayoutEffect(() => {
    if (!resources) {
      return;
    }

    const dummy = new THREE.Object3D();

    const floors = floorsRef.current;
    const ceilings = ceilingsRef.current;
    const walls = wallsRef.current;
    const pedestals = pedestalsRef.current;
    const posterFrames = posterFramesRef.current;

    if (floors && typeof floors.setMatrixAt === 'function') {
      for (let s = 0; s < safeSegments; s++) {
        dummy.position.set(
          0,
          -SLAB_THICKNESS / 2,
          -(s * SEGMENT_LENGTH + SEGMENT_LENGTH / 2)
        );
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        floors.setMatrixAt(s, dummy.matrix);
      }
      floors.instanceMatrix.needsUpdate = true;
      floors.computeBoundingSphere();
    }

    if (ceilings && typeof ceilings.setMatrixAt === 'function') {
      for (let s = 0; s < safeSegments; s++) {
        dummy.position.set(
          0,
          SEGMENT_HEIGHT + SLAB_THICKNESS / 2,
          -(s * SEGMENT_LENGTH + SEGMENT_LENGTH / 2)
        );
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        ceilings.setMatrixAt(s, dummy.matrix);
      }
      ceilings.instanceMatrix.needsUpdate = true;
      ceilings.computeBoundingSphere();
    }

    if (walls && typeof walls.setMatrixAt === 'function') {
      let wallIdx = 0;
      const halfWidth = SEGMENT_WIDTH / 2 + WALL_THICKNESS / 2;
      for (let s = 0; s < safeSegments; s++) {
        const segCenterZ = -(s * SEGMENT_LENGTH + SEGMENT_LENGTH / 2);
        for (const side of [-1, 1] as const) {
          dummy.position.set(side * halfWidth, SEGMENT_HEIGHT / 2, segCenterZ);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          walls.setMatrixAt(wallIdx++, dummy.matrix);
        }
      }
      walls.instanceMatrix.needsUpdate = true;
      walls.computeBoundingSphere();
    }

    const totalBoothSlots = safeSegments * BOOTHS_PER_SEGMENT;

    if (pedestals && typeof pedestals.setMatrixAt === 'function') {
      for (let i = 0; i < totalBoothSlots; i++) {
        const t = calculateBoothTransform(i);
        dummy.position.set(t.x, PEDESTAL_HEIGHT / 2, t.z);
        dummy.rotation.set(0, t.rotationY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pedestals.setMatrixAt(i, dummy.matrix);
      }
      pedestals.instanceMatrix.needsUpdate = true;
      pedestals.computeBoundingSphere();
    }

    if (posterFrames && typeof posterFrames.setMatrixAt === 'function') {
      for (let i = 0; i < totalBoothSlots; i++) {
        const t = calculateBoothTransform(i);
        dummy.position.set(t.side * POSTER_WALL_X, 2.2, t.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        posterFrames.setMatrixAt(i, dummy.matrix);
      }
      posterFrames.instanceMatrix.needsUpdate = true;
      posterFrames.computeBoundingSphere();
    }
  }, [safeSegments, resources]);

  const totalBoothSlots = safeSegments * BOOTHS_PER_SEGMENT;

  return (
    <group name="Greybox_Gallery_Root">
      {/* Start_Cap: Lobby area at z >= 0 */}
      <group name="Start_Cap" position={[0, 0, 0]}>
        <mesh
          name={BLENDER_NODE_NAMES.navFloor}
          position={[0, -SLAB_THICKNESS / 2, LOBBY_LENGTH / 2]}
        >
          <boxGeometry args={[SEGMENT_WIDTH, SLAB_THICKNESS, LOBBY_LENGTH]} />
          <meshStandardMaterial color="#172033" roughness={0.85} />
        </mesh>
        <mesh position={[0, SEGMENT_HEIGHT + SLAB_THICKNESS / 2, LOBBY_LENGTH / 2]}>
          <boxGeometry args={[SEGMENT_WIDTH, SLAB_THICKNESS, LOBBY_LENGTH]} />
          <meshStandardMaterial color="#0f172a" roughness={0.9} />
        </mesh>
        <mesh
          name={BLENDER_NODE_NAMES.colliderWall}
          position={[0, SEGMENT_HEIGHT / 2, LOBBY_LENGTH + WALL_THICKNESS / 2]}
        >
          <boxGeometry args={[SEGMENT_WIDTH, SEGMENT_HEIGHT, WALL_THICKNESS]} />
          <meshStandardMaterial color="#334155" roughness={0.8} />
        </mesh>
        <mesh
          name={BLENDER_NODE_NAMES.colliderWall}
          position={[-(SEGMENT_WIDTH / 2 + WALL_THICKNESS / 2), SEGMENT_HEIGHT / 2, LOBBY_LENGTH / 2]}
        >
          <boxGeometry args={[WALL_THICKNESS, SEGMENT_HEIGHT, LOBBY_LENGTH]} />
          <meshStandardMaterial color="#334155" roughness={0.8} />
        </mesh>
        <mesh
          name={BLENDER_NODE_NAMES.colliderWall}
          position={[SEGMENT_WIDTH / 2 + WALL_THICKNESS / 2, SEGMENT_HEIGHT / 2, LOBBY_LENGTH / 2]}
        >
          <boxGeometry args={[WALL_THICKNESS, SEGMENT_HEIGHT, LOBBY_LENGTH]} />
          <meshStandardMaterial color="#334155" roughness={0.8} />
        </mesh>

        {/* Lobby Welcome & Directory Header */}
        <Suspense fallback={null}>
          <Text
            position={[0, 3.6, 0.2]}
            rotation={[0, 0, 0]}
            fontSize={0.42}
            color="#e2e8f0"
            anchorX="center"
            anchorY="middle"
          >
            Auto-Expand 3D Gallery
          </Text>
        </Suspense>
      </group>

      {/* Instanced Modular Gallery Segments (dispose={null} prevents R3F auto-disposing shared geometry/material on expansion) */}
      {resources && (
        <>
          <instancedMesh
            key={`floors-${safeSegments}`}
            ref={floorsRef}
            name={BLENDER_NODE_NAMES.navFloor}
            args={[resources.floorGeo, resources.floorMat, safeSegments]}
            dispose={null}
            frustumCulled={false}
            {...({ 'data-shared-instanced': 'true' } as Record<string, string>)}
          />
          <instancedMesh
            key={`ceilings-${safeSegments}`}
            ref={ceilingsRef}
            name="Gallery_Ceiling"
            args={[resources.ceilingGeo, resources.ceilingMat, safeSegments]}
            dispose={null}
            frustumCulled={false}
            {...({ 'data-shared-instanced': 'true' } as Record<string, string>)}
          />
          <instancedMesh
            key={`walls-${safeSegments}`}
            ref={wallsRef}
            name={BLENDER_NODE_NAMES.colliderWall}
            args={[resources.wallGeo, resources.wallMat, safeSegments * 2]}
            dispose={null}
            frustumCulled={false}
            {...({ 'data-shared-instanced': 'true' } as Record<string, string>)}
          />
          <instancedMesh
            key={`pedestals-${safeSegments}`}
            ref={pedestalsRef}
            name={BLENDER_NODE_NAMES.colliderWall}
            args={[resources.pedestalGeo, resources.pedestalMat, totalBoothSlots]}
            dispose={null}
            frustumCulled={false}
            {...({ 'data-shared-instanced': 'true' } as Record<string, string>)}
          />
          <instancedMesh
            key={`poster-frames-${safeSegments}`}
            ref={posterFramesRef}
            name={BLENDER_NODE_NAMES.colliderWall}
            args={[
              resources.posterFrameGeo,
              resources.posterFrameMat,
              totalBoothSlots,
            ]}
            dispose={null}
            frustumCulled={false}
            {...({ 'data-shared-instanced': 'true' } as Record<string, string>)}
          />
        </>
      )}

      {/* Interactive Corridor Waypoints (Waypoint_01..N) */}
      {anchors.waypoints.map((wp) => (
        <group
          key={wp.id}
          name={wp.id}
          position={wp.position}
          userData={{ segmentIndex: wp.segmentIndex }}
        >
          <mesh name="Waypoint_Ring" rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.28, 0.42, 24]} />
            <meshBasicMaterial color="#38bdf8" side={THREE.DoubleSide} />
          </mesh>
          {/* Filled subtle hit disc so center-aimed VR Gaze Reticle hits reliably */}
          <mesh
            name="Waypoint_HitDisc"
            position={[0, -0.002, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <circleGeometry args={[0.42, 24]} />
            <meshBasicMaterial
              color="#38bdf8"
              transparent
              opacity={0.08}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      ))}

      {/* Sofa / Seating Anchors (Seat_01..N) */}
      {anchors.seats.map((seat) => (
        <group
          key={seat.id}
          name={seat.id}
          position={seat.position}
          rotation={[0, seat.rotationY, 0]}
          userData={{ segmentIndex: seat.segmentIndex }}
        >
          <mesh name={BLENDER_NODE_NAMES.colliderWall} position={[0, 0.25, 0]}>
            <boxGeometry args={[1.6, 0.5, 0.7]} />
            <meshStandardMaterial color="#1e40af" roughness={0.75} />
          </mesh>
        </group>
      ))}

      {/* End_Cap positioned dynamically at z_end = -(S * 12)m */}
      <group name="End_Cap" position={[0, 0, anchors.endCapZ]}>
        <mesh
          name={BLENDER_NODE_NAMES.colliderWall}
          position={[0, SEGMENT_HEIGHT / 2, -WALL_THICKNESS / 2]}
        >
          <boxGeometry args={[SEGMENT_WIDTH, SEGMENT_HEIGHT, WALL_THICKNESS]} />
          <meshStandardMaterial color="#1e293b" roughness={0.8} />
        </mesh>

        {approvedCount === 0 && (
          <group name="Empty_Gallery_Notice" position={[0, 2.4, 0.15]}>
            <mesh position={[0, 0, -0.05]}>
              <planeGeometry args={[5.4, 1.4]} />
              <meshBasicMaterial color="#0f172a" />
            </mesh>
            <Suspense fallback={null}>
              <Text
                fontSize={0.34}
                color="#38bdf8"
                anchorX="center"
                anchorY="middle"
                maxWidth={5.0}
                textAlign="center"
              >
                Belum ada karya tayang
              </Text>
            </Suspense>
          </group>
        )}
      </group>
    </group>
  );
}

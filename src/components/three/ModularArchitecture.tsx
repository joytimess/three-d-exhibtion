'use client';

import React, {
  Component,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import * as THREE from 'three';
import { Text, useGLTF } from '@react-three/drei';
import {
  BLENDER_NODE_NAMES,
  SEGMENT_LENGTH,
} from '@/lib/constants/exhibition';
import {
  ARCHITECTURE_MODULE_URLS,
  extractSegmentAnchors,
  isColliderWallNodeName,
  isNavFloorNodeName,
  validateBlenderModule,
} from '@/lib/three/blenderContract';
import { calculateEndCapZ } from '@/lib/three/layout';
import { GreyboxArchitecture } from './GreyboxArchitecture';

export interface ModularArchitectureProps {
  segmentCount: number;
  approvedCount: number;
  architectureMode?: 'blender' | 'greybox';
}

interface ExtractedSegmentMesh {
  key: string;
  name: string;
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  localMatrix: THREE.Matrix4;
}

interface ArchitectureErrorBoundaryProps {
  fallback: React.ReactNode;
  children: React.ReactNode;
}

interface ArchitectureErrorBoundaryState {
  hasError: boolean;
}

class ArchitectureErrorBoundary extends Component<
  ArchitectureErrorBoundaryProps,
  ArchitectureErrorBoundaryState
> {
  constructor(props: ArchitectureErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ArchitectureErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error(
      '[ModularArchitecture] Falling back to GreyboxArchitecture:',
      error.message
    );
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function configureGlassAndBakedMaterials(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) {
      return;
    }
    mesh.castShadow = false;
    mesh.receiveShadow = false;

    const isGlassMesh = obj.name.toLowerCase().includes('glass');
    const materials = Array.isArray(mesh.material)
      ? mesh.material
      : [mesh.material];

    for (const mat of materials) {
      if (!mat) {
        continue;
      }
      if (isGlassMesh || mat.transparent) {
        mat.transparent = true;
        mat.depthWrite = false;
        if (isGlassMesh && mat.opacity > 0.35) {
          mat.opacity = 0.22;
        }
      }
    }
  });
}

function resolveInstancedMeshContractName(
  mesh: THREE.Mesh,
  root: THREE.Object3D,
  fallbackIndex: number
): string {
  let cursor: THREE.Object3D | null = mesh;
  while (cursor && cursor !== root) {
    const name = cursor.name;
    if (name && (isNavFloorNodeName(name) || isColliderWallNodeName(name))) {
      return name;
    }
    cursor = cursor.parent;
  }
  return mesh.name || `Gallery_Mesh_${fallbackIndex}`;
}

function extractInstancedMeshes(root: THREE.Object3D): ExtractedSegmentMesh[] {
  root.updateWorldMatrix(true, true);
  const inverseRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const result: ExtractedSegmentMesh[] = [];
  let index = 0;

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || !mesh.material) {
      return;
    }
    const localMatrix = new THREE.Matrix4().multiplyMatrices(
      inverseRoot,
      mesh.matrixWorld
    );
    const currentIndex = index++;
    const resolvedName = resolveInstancedMeshContractName(
      mesh,
      root,
      currentIndex + 1
    );
    result.push({
      key: `${resolvedName}-${currentIndex}`,
      name: resolvedName,
      geometry: mesh.geometry,
      material: mesh.material,
      localMatrix,
    });
  });

  return result;
}

interface InstancedSegmentMeshLayerProps {
  source: ExtractedSegmentMesh;
  segmentCount: number;
}

function InstancedSegmentMeshLayer({
  source,
  segmentCount,
}: InstancedSegmentMeshLayerProps): React.JSX.Element {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const instanced = meshRef.current;
    if (!instanced || typeof instanced.setMatrixAt !== 'function') {
      return;
    }

    instanced.matrixAutoUpdate = false;
    instanced.updateMatrix();

    const offsetMatrix = new THREE.Matrix4();
    const composedMatrix = new THREE.Matrix4();

    for (let s = 0; s < segmentCount; s++) {
      offsetMatrix.makeTranslation(0, 0, -(s * SEGMENT_LENGTH));
      composedMatrix.multiplyMatrices(offsetMatrix, source.localMatrix);
      instanced.setMatrixAt(s, composedMatrix);
    }

    instanced.instanceMatrix.needsUpdate = true;
    instanced.computeBoundingSphere();
  }, [segmentCount, source.localMatrix]);

  return (
    <instancedMesh
      key={`${source.key}-${segmentCount}`}
      ref={meshRef}
      name={source.name}
      args={[source.geometry, source.material, segmentCount]}
      dispose={null}
      frustumCulled={false}
      {...({
        'data-shared-instanced': 'true',
        'data-instance-count': String(segmentCount),
      } as Record<string, string>)}
    />
  );
}

interface BlenderArchitectureInnerProps {
  segmentCount: number;
  approvedCount: number;
}

function BlenderArchitectureInner({
  segmentCount,
  approvedCount,
}: BlenderArchitectureInnerProps): React.JSX.Element {
  const safeSegments = Number.isFinite(segmentCount)
    ? Math.max(1, Math.floor(segmentCount))
    : 1;

  const lobbyGltf = useGLTF(ARCHITECTURE_MODULE_URLS.start_lobby);
  const segmentGltf = useGLTF(ARCHITECTURE_MODULE_URLS.gallery_segment);
  const endCapGltf = useGLTF(ARCHITECTURE_MODULE_URLS.end_cap);

  const validation = useMemo(() => {
    const lobbyCheck = validateBlenderModule(lobbyGltf.scene, 'start_lobby');
    const segmentCheck = validateBlenderModule(
      segmentGltf.scene,
      'gallery_segment'
    );
    const endCapCheck = validateBlenderModule(endCapGltf.scene, 'end_cap');
    return {
      valid: lobbyCheck.valid && segmentCheck.valid && endCapCheck.valid,
      lobbyMissing: lobbyCheck.missingNodes,
      segmentMissing: segmentCheck.missingNodes,
      endCapMissing: endCapCheck.missingNodes,
    };
  }, [lobbyGltf.scene, segmentGltf.scene, endCapGltf.scene]);

  useEffect(() => {
    if (!validation.valid) {
      console.warn('[ModularArchitecture] Invalid Blender contract, falling back to Greybox:', {
        lobbyMissing: validation.lobbyMissing,
        segmentMissing: validation.segmentMissing,
        endCapMissing: validation.endCapMissing,
      });
    }
  }, [validation]);

  const clonedLobby = useMemo(() => {
    const clone = lobbyGltf.scene.clone(true);
    configureGlassAndBakedMaterials(clone);
    return clone;
  }, [lobbyGltf.scene]);

  const clonedEndCap = useMemo(() => {
    const clone = endCapGltf.scene.clone(true);
    configureGlassAndBakedMaterials(clone);
    return clone;
  }, [endCapGltf.scene]);

  const segmentMeshes = useMemo(() => {
    configureGlassAndBakedMaterials(segmentGltf.scene);
    return extractInstancedMeshes(segmentGltf.scene);
  }, [segmentGltf.scene]);

  const lobbyAnchors = useMemo(
    () => extractSegmentAnchors(lobbyGltf.scene),
    [lobbyGltf.scene]
  );

  const segmentAnchors = useMemo(
    () => extractSegmentAnchors(segmentGltf.scene),
    [segmentGltf.scene]
  );

  const expandedAnchors = useMemo(() => {
    const waypoints: Array<{
      id: string;
      position: [number, number, number];
      segmentIndex: number;
    }> = [];
    const seats: Array<{
      id: string;
      position: [number, number, number];
      rotationY: number;
      segmentIndex: number;
    }> = [];

    let wpCounter = 1;
    let seatCounter = 1;

    for (const wp of lobbyAnchors.waypoints) {
      waypoints.push({
        id: `${BLENDER_NODE_NAMES.waypointPrefix}${String(wpCounter++).padStart(2, '0')}`,
        position: [wp.position[0], Math.max(wp.position[1], 0.02), wp.position[2]],
        segmentIndex: 0,
      });
    }

    for (let s = 0; s < safeSegments; s++) {
      const zOffset = -(s * SEGMENT_LENGTH);

      for (const wp of segmentAnchors.waypoints) {
        waypoints.push({
          id: `${BLENDER_NODE_NAMES.waypointPrefix}${String(wpCounter++).padStart(2, '0')}`,
          position: [
            wp.position[0],
            Math.max(wp.position[1], 0.02),
            wp.position[2] + zOffset,
          ],
          segmentIndex: s,
        });
      }

      for (const seat of segmentAnchors.seats) {
        seats.push({
          id: `${BLENDER_NODE_NAMES.seatPrefix}${String(seatCounter++).padStart(2, '0')}`,
          position: [seat.position[0], seat.position[1], seat.position[2] + zOffset],
          rotationY: seat.rotationY,
          segmentIndex: s,
        });
      }
    }

    return {
      endCapZ: calculateEndCapZ(safeSegments),
      waypoints,
      seats,
    };
  }, [lobbyAnchors, segmentAnchors, safeSegments]);

  if (!validation.valid) {
    return (
      <GreyboxArchitecture
        segmentCount={safeSegments}
        approvedCount={approvedCount}
      />
    );
  }

  return (
    <group name="Modular_Gallery_Root">
      {/* Start_Cap: Blender Lobby Module */}
      <group name="Start_Cap" position={[0, 0, 0]}>
        <primitive object={clonedLobby} dispose={null} />
        <Suspense fallback={null}>
          <Text
            position={[0, 3.85, 0.36]}
            rotation={[0, 0, 0]}
            fontSize={0.38}
            color="#e2e8f0"
            anchorX="center"
            anchorY="middle"
          >
            Auto-Expand 3D Gallery
          </Text>
        </Suspense>
      </group>

      {/* Instanced Blender gallery_segment.glb meshes (constant draw calls 1..25+ segments) */}
      <group name="Modular_Gallery_Segments">
        {segmentMeshes.map((source) => (
          <InstancedSegmentMeshLayer
            key={source.key}
            source={source}
            segmentCount={safeSegments}
          />
        ))}
      </group>

      {/* Interactive Corridor & Lobby Waypoints (ring + filled hit disc for VR Gaze Reticle) */}
      {expandedAnchors.waypoints.map((wp) => (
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

      {/* Interactive Sofa Hit Volumes aligned to instanced Blender sofas (Seat_01..N) */}
      {expandedAnchors.seats.map((seat) => (
        <group
          key={seat.id}
          name={seat.id}
          position={seat.position}
          rotation={[0, seat.rotationY, 0]}
          userData={{ segmentIndex: seat.segmentIndex }}
        >
          <mesh name={BLENDER_NODE_NAMES.colliderWall} position={[0, 0.36, 0]}>
            <boxGeometry args={[1.82, 0.72, 0.84]} />
            <meshBasicMaterial
              transparent
              opacity={0}
              depthWrite={false}
              colorWrite={false}
            />
          </mesh>
        </group>
      ))}

      {/* End_Cap positioned dynamically at z_end = -(S * 12)m */}
      <group name="End_Cap" position={[0, 0, expandedAnchors.endCapZ]}>
        <primitive object={clonedEndCap} dispose={null} />

        {approvedCount === 0 && (
          <group name="Empty_Gallery_Notice" position={[0, 1.05, 0.18]}>
            <mesh position={[0, 0, -0.04]}>
              <planeGeometry args={[5.4, 0.9]} />
              <meshBasicMaterial color="#0f172a" />
            </mesh>
            <Suspense fallback={null}>
              <Text
                fontSize={0.32}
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

export function ModularArchitecture({
  segmentCount,
  approvedCount,
  architectureMode = 'blender',
}: ModularArchitectureProps): React.JSX.Element {
  const safeSegments = Number.isFinite(segmentCount)
    ? Math.max(1, Math.floor(segmentCount))
    : 1;

  const greyboxFallback = (
    <GreyboxArchitecture
      segmentCount={safeSegments}
      approvedCount={approvedCount}
    />
  );

  if (architectureMode === 'greybox') {
    return greyboxFallback;
  }

  return (
    <ArchitectureErrorBoundary fallback={greyboxFallback}>
      <Suspense fallback={greyboxFallback}>
        <BlenderArchitectureInner
          segmentCount={safeSegments}
          approvedCount={approvedCount}
        />
      </Suspense>
    </ArchitectureErrorBoundary>
  );
}

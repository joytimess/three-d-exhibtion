'use client';

import React, { Suspense, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { isWebGL2Supported } from '@/lib/vr/deviceCheck';
import { clampFrameDelta } from '@/lib/three/rpm';
import { createAvatarRig } from '@/components/three/RiggedAvatar';

const FOV_DEG = 28;
/** Extra room around the character so head and feet never touch the edge. */
const FRAME_PADDING = 1.08;

interface FramedAvatarProps {
  modelUrl: string;
}

/**
 * The preset's real rigged GLB playing its looping "Idle" clip. The clip is
 * applied before measuring, so the character is framed in its idle stance and
 * never shown in the T-pose of the bind skeleton.
 */
function FramedAvatar({ modelUrl }: FramedAvatarProps): React.JSX.Element {
  const { scene, animations } = useGLTF(modelUrl);
  const rig = useMemo(
    () => createAvatarRig(scene, animations, modelUrl),
    [scene, animations, modelUrl]
  );
  const [framing, setFraming] = useState<{ centerY: number; distance: number } | null>(null);

  useLayoutEffect(() => {
    rig.play('idle');
    rig.mixer.update(0);
    rig.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rig.root);
    const height = Math.max(box.max.y - box.min.y, 0.1);
    const halfFov = THREE.MathUtils.degToRad(FOV_DEG / 2);
    setFraming({
      centerY: (box.min.y + box.max.y) / 2,
      distance: (height / 2 / Math.tan(halfFov)) * FRAME_PADDING,
    });
  }, [rig]);

  useEffect(() => {
    return () => rig.dispose();
  }, [rig]);

  useFrame((state, delta) => {
    rig.mixer.update(clampFrameDelta(delta));
    if (framing) {
      state.camera.position.set(0, framing.centerY, framing.distance);
      state.camera.lookAt(0, framing.centerY, 0);
    }
  });

  return <primitive object={rig.root} />;
}

export interface AvatarPreview3DProps {
  modelUrl: string;
  className?: string;
}

/** Small self-contained canvas showing one avatar preset idling. */
export default function AvatarPreview3D({
  modelUrl,
  className,
}: AvatarPreview3DProps): React.JSX.Element | null {
  const [supported, setSupported] = useState(false);

  useEffect(() => {
    setSupported(isWebGL2Supported());
  }, []);

  if (!supported) {
    return null;
  }

  return (
    <div className={className} aria-hidden="true">
      <Canvas
        dpr={[1, 1.5]}
        camera={{ fov: FOV_DEG, position: [0, 1, 4], near: 0.1, far: 50 }}
        gl={{ alpha: true, antialias: true }}
        style={{ width: '100%', height: '100%', pointerEvents: 'none' }}
      >
        <hemisphereLight args={['#FFFAE7', '#DEDBC8', 1.1]} />
        <directionalLight position={[2.5, 4, 3]} intensity={1.6} />
        <Suspense fallback={null}>
          <FramedAvatar modelUrl={modelUrl} />
        </Suspense>
      </Canvas>
    </div>
  );
}

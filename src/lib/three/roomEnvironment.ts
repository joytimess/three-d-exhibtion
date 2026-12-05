import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { HYBRID_LIGHTING } from '@/lib/three/lightingConfig';

export interface RoomEnvironmentMap {
  texture: THREE.Texture;
  dispose(): void;
}

/**
 * PMREM environment from RoomEnvironment (satin reflections on the wood floor,
 * glass and brass). Kept separate from the component so tests can mock it:
 * jsdom has no WebGL.
 */
export function createRoomEnvironmentMap(
  gl: THREE.WebGLRenderer
): RoomEnvironmentMap {
  const pmrem = new THREE.PMREMGenerator(gl);
  const room = new RoomEnvironment();
  const target = pmrem.fromScene(room, HYBRID_LIGHTING.roomEnvironmentSigma);
  return {
    texture: target.texture,
    dispose() {
      target.dispose();
      pmrem.dispose();
      room.dispose();
    },
  };
}

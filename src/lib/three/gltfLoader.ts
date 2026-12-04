import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export const DEFAULT_DRACO_DECODER_PATH =
  'https://www.gstatic.com/draco/versioned/decoders/1.5.5/';

export interface ConfiguredGltfLoader {
  loader: GLTFLoader;
  dracoLoader: DRACOLoader;
  dispose: () => void;
}

export function createConfiguredGltfLoader(
  dracoDecoderPath: string = DEFAULT_DRACO_DECODER_PATH
): ConfiguredGltfLoader {
  const loader = new GLTFLoader();
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath(dracoDecoderPath);

  loader.setDRACOLoader(dracoLoader);
  loader.setMeshoptDecoder(MeshoptDecoder);

  return {
    loader,
    dracoLoader,
    dispose: () => {
      dracoLoader.dispose();
    },
  };
}

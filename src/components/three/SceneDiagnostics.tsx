'use client';

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  createFpsMeter,
  isDiagEnabled,
  type SceneDiagSnapshot,
} from '@/lib/three/diagnostics';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';

const PUBLISH_INTERVAL_MS = 500;

/**
 * Opt-in measurement overlay data. Renders nothing; only active with `?diag=1`.
 * Publishes `window.__EXHIBITION_DIAG__` every 500 ms for browser verification.
 */
export function SceneDiagnostics(): null {
  const gl = useThree((s) => s.gl);
  const meterRef = useRef(createFpsMeter(60));
  const fpsRef = useRef(0);
  const enabledRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !isDiagEnabled(window.location.search)) {
      return;
    }
    enabledRef.current = true;

    const id = window.setInterval(() => {
      const snapshot: SceneDiagSnapshot = {
        fps: fpsRef.current,
        textures: gl.info.memory.textures,
        geometries: gl.info.memory.geometries,
        drawCalls: gl.info.render.calls,
        contractMissing: useExhibitionStore.getState().layoutContractMissing,
        remoteAvatars: useMultiplayerStore.getState().remotePlayerIds.length,
      };
      window.__EXHIBITION_DIAG__ = snapshot;
    }, PUBLISH_INTERVAL_MS);

    return () => {
      window.clearInterval(id);
      enabledRef.current = false;
      delete window.__EXHIBITION_DIAG__;
    };
  }, [gl]);

  useFrame((_state, delta) => {
    if (enabledRef.current) {
      fpsRef.current = meterRef.current.push(delta);
    }
  });

  return null;
}

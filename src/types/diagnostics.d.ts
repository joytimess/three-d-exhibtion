import type { SceneDiagSnapshot } from '@/lib/three/diagnostics';

declare global {
  interface Window {
    /** Set only when the page is opened with `?diag=1` (see SceneDiagnostics). */
    __EXHIBITION_DIAG__?: SceneDiagSnapshot;
  }
}

export {};

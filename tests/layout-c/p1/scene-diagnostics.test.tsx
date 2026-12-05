import React from 'react';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';

const { fakeGl } = vi.hoisted(() => ({
  fakeGl: {
    info: {
      memory: { textures: 7, geometries: 3 },
      render: { calls: 12 },
    },
  },
}));

vi.mock('@react-three/fiber', () => ({
  useThree: (selector?: (s: { gl: unknown }) => unknown) =>
    selector ? selector({ gl: fakeGl }) : { gl: fakeGl },
  useFrame: vi.fn(),
}));

import { SceneDiagnostics } from '@/components/three/SceneDiagnostics';

describe('SceneDiagnostics (?diag=1)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    delete window.__EXHIBITION_DIAG__;
    useExhibitionStore.setState({ layoutContractMissing: [] });
    useMultiplayerStore.setState({ remotePlayerIds: [] });
  });

  afterEach(() => {
    vi.useRealTimers();
    window.history.replaceState({}, '', '/');
  });

  it('writes nothing without the diag query', () => {
    window.history.replaceState({}, '', '/exhibition');
    render(React.createElement(SceneDiagnostics));
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(window.__EXHIBITION_DIAG__).toBeUndefined();
  });

  it('publishes a snapshot every 500 ms when ?diag=1', () => {
    window.history.replaceState({}, '', '/exhibition?diag=1');
    useExhibitionStore.setState({ layoutContractMissing: [] });
    useMultiplayerStore.setState({ remotePlayerIds: ['a', 'b'] });
    render(React.createElement(SceneDiagnostics));

    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(window.__EXHIBITION_DIAG__).toEqual({
      fps: 0,
      textures: 7,
      geometries: 3,
      drawCalls: 12,
      contractMissing: [],
      remoteAvatars: 2,
    });
  });

  it('removes the snapshot on unmount', () => {
    window.history.replaceState({}, '', '/exhibition?diag=1');
    const { unmount } = render(React.createElement(SceneDiagnostics));
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(window.__EXHIBITION_DIAG__).toBeDefined();

    unmount();
    expect(window.__EXHIBITION_DIAG__).toBeUndefined();
  });
});

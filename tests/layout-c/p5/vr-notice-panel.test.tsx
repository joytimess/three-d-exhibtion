import React from 'react';
import * as THREE from 'three';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  VR_NOTICE_PANEL_USER_DATA,
  VrNoticePanel,
} from '@/components/three/VrWorldPanels';
import { findClosestGazeHit } from '@/lib/vr/gazeEngine';
import { useNoticeStore } from '@/stores/noticeStore';
import { useVrStore } from '@/stores/vrStore';

vi.mock('@react-three/fiber', () => ({
  useFrame: () => {},
  useThree: () => ({ camera: new THREE.PerspectiveCamera() }),
}));

vi.mock('@react-three/drei', () => ({
  Text: ({ children }: { children?: React.ReactNode }) => <text>{children}</text>,
  Billboard: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  useGLTF: Object.assign(() => ({ scene: new THREE.Group() }), {
    preload: vi.fn(),
    clear: vi.fn(),
  }),
}));

const SEAT_TEXT = 'Kursi baru saja ditempati pengunjung lain';

describe('Plan-05 Task 2: world-space notice panel', () => {
  beforeEach(() => {
    useVrStore.setState({ mode: 'vr' });
    useNoticeStore.setState({ notice: null });
  });

  afterEach(() => {
    useVrStore.setState({ mode: 'select' });
    useNoticeStore.setState({ notice: null });
  });

  it('shows the notice text as a world-space panel in VR', () => {
    const { container } = render(<VrNoticePanel />);
    expect(container.querySelector('group[name="VrNotice_Panel"]')).toBeNull();

    act(() => {
      useNoticeStore.getState().showNotice(SEAT_TEXT);
    });

    expect(container.querySelector('group[name="VrNotice_Panel"]')).not.toBeNull();
    expect(container.querySelector('text')?.textContent).toBe(SEAT_TEXT);
  });

  it('disappears when the notice is cleared', () => {
    act(() => {
      useNoticeStore.getState().showNotice(SEAT_TEXT);
    });
    const { container } = render(<VrNoticePanel />);
    const id = useNoticeStore.getState().notice?.id ?? -1;

    act(() => {
      useNoticeStore.getState().clearNotice(id);
    });

    expect(container.querySelector('group[name="VrNotice_Panel"]')).toBeNull();
  });

  it('is not rendered outside VR', () => {
    useVrStore.setState({ mode: 'non-vr' });
    act(() => {
      useNoticeStore.getState().showNotice(SEAT_TEXT);
    });

    const { container } = render(<VrNoticePanel />);

    expect(container.querySelector('group[name="VrNotice_Panel"]')).toBeNull();
  });

  it('is tagged so gaze cannot target it, and gaze passes through its children', () => {
    expect(VR_NOTICE_PANEL_USER_DATA.raycastIgnore).toBe(true);

    const panel = new THREE.Group();
    panel.name = 'VrNotice_Panel';
    panel.userData = { ...VR_NOTICE_PANEL_USER_DATA };
    const insidePanel = new THREE.Mesh();
    insidePanel.name = 'Waypoint_01';
    panel.add(insidePanel);
    const out = { targetId: null, object: null } as Parameters<
      typeof findClosestGazeHit
    >[1];

    // Control: the same named mesh outside the panel is a gaze target.
    const control = new THREE.Mesh();
    control.name = 'Waypoint_01';
    expect(findClosestGazeHit([{ object: control, distance: 2 }], out)).toBe(true);

    expect(findClosestGazeHit([{ object: insidePanel, distance: 2 }], out)).toBe(false);
    expect(out.targetId).toBeNull();
  });
});

import React from 'react';
import * as THREE from 'three';
import { act, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type CameraTransitionRequest,
  SofaInteraction,
} from '@/components/three/SofaInteraction';
import { parseVrGazeTarget } from '@/components/three/VrWorldPanels';
import { isMarkerVisible } from '@/lib/three/locomotionMachine';
import { SEAT_NODE_IDS, type SeatNodeId } from '@/lib/three/layoutCContract';
import type { LayoutCRegistry, SeatAnchorC } from '@/lib/three/layoutCRegistry';
import {
  type SeatPort,
  type SeatRequestOutcome,
} from '@/lib/three/seatPort';
import { findClosestGazeHit } from '@/lib/vr/gazeEngine';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import { useLocomotionStore, useResetLocomotionOnModeChange } from '@/stores/locomotionStore';
import { useNoticeStore } from '@/stores/noticeStore';
import type { ExperienceMode } from '@/stores/vrStore';

const COURTYARD_03: SeatNodeId = 'Seat_Courtyard_03';
const COURTYARD_04: SeatNodeId = 'Seat_Courtyard_04';

const seats = Object.fromEntries(
  SEAT_NODE_IDS.map((id, i): [SeatNodeId, SeatAnchorC] => [
    id,
    { id, position: [-10 + i, 0.45, -5], nodeYaw: 0 },
  ])
) as Record<SeatNodeId, SeatAnchorC>;

const registry = { seats } as unknown as LayoutCRegistry;

function makeFakePort() {
  const occupied = new Set<SeatNodeId>();
  const pending: Array<(outcome: SeatRequestOutcome) => void> = [];
  const port: SeatPort = {
    isOccupiedByOther: (seatId) => occupied.has(seatId),
    request: vi.fn(
      () =>
        new Promise<SeatRequestOutcome>((resolve) => {
          pending.push(resolve);
        })
    ),
    release: vi.fn(),
  };
  return { port, occupied, pending };
}

async function resolveRequest(
  pending: Array<(outcome: SeatRequestOutcome) => void>,
  outcome: SeatRequestOutcome
): Promise<void> {
  await act(async () => {
    pending.shift()?.(outcome);
  });
}

function requestSeat(seatId: SeatNodeId): void {
  act(() => {
    useLocomotionStore.getState().requestSeatIntent(seatId);
  });
}

describe('Plan-05 Task 1: VR seat flow through the shared seat port', () => {
  let unmount: () => void = () => {};

  beforeEach(() => {
    useExhibitionStore.setState({ layoutRegistry: registry, walkBounds: null });
    useLocomotionStore.getState().reset();
    useNoticeStore.setState({ notice: null });
  });

  afterEach(() => {
    unmount();
  });

  function mount(
    port: SeatPort,
    approachMode?: 'walk' | 'teleport'
  ): ReturnType<typeof vi.fn<(req: CameraTransitionRequest) => void>> {
    const onCameraTransition = vi.fn<(req: CameraTransitionRequest) => void>();
    const view = render(
      React.createElement(SofaInteraction, {
        seatPort: port,
        onCameraTransition,
        approachMode,
      })
    );
    unmount = view.unmount;
    return onCameraTransition;
  }

  it('teleport mode requests seat without walking', async () => {
    const { port, pending } = makeFakePort();
    const onCameraTransition = mount(port, 'teleport');

    requestSeat(COURTYARD_03);

    // No frame ticks happen here: the request must start from the intent alone.
    expect(port.request).toHaveBeenCalledWith(COURTYARD_03);
    expect(useLocomotionStore.getState().mode).toBe('SEAT_PENDING');

    await resolveRequest(pending, 'SEAT_GRANTED');

    expect(useLocomotionStore.getState().mode).toBe('SITTING');
    const req = onCameraTransition.mock.calls.at(-1)?.[0];
    expect(req?.position[1]).toBeCloseTo(1.18, 5);
  });

  it('teleport mode switches seats: releases the old seat before requesting the new one', async () => {
    const { port, pending } = makeFakePort();
    mount(port, 'teleport');

    requestSeat(COURTYARD_03);
    await resolveRequest(pending, 'SEAT_GRANTED');
    expect(useLocomotionStore.getState().seatId).toBe(COURTYARD_03);

    requestSeat(COURTYARD_04);

    expect(port.release).toHaveBeenCalledWith(COURTYARD_03);
    expect(port.request).toHaveBeenLastCalledWith(COURTYARD_04);
    const releasedAt = vi.mocked(port.release).mock.invocationCallOrder[0];
    const requestedAt = vi.mocked(port.request).mock.invocationCallOrder[1];
    expect(releasedAt).toBeLessThan(requestedAt);
  });

  it('teleport mode: an occupied seat shows the notice and never requests', () => {
    const { port, occupied } = makeFakePort();
    occupied.add(COURTYARD_03);
    mount(port, 'teleport');

    requestSeat(COURTYARD_03);

    expect(useNoticeStore.getState().notice?.text).toBe(
      'Kursi sudah ditempati pengunjung lain'
    );
    expect(port.request).not.toHaveBeenCalled();
  });

  it('parses the hero collider as a hero gaze target and leaves seats unchanged', () => {
    expect(parseVrGazeTarget('Hero_Joseph_Plateau_Collider')).toEqual({ type: 'hero' });
    expect(parseVrGazeTarget('Seat_Lounge_02')).toEqual({
      type: 'seat',
      id: 'Seat_Lounge_02',
    });
  });

  it('gaze engine classifies a seat pick volume by its gazeTargetId', () => {
    const pick = new THREE.Mesh();
    pick.userData = {
      interactable: 'seat',
      seatId: 'Seat_Lounge_02',
      gazeTargetId: 'Seat_Lounge_02',
    };
    const out = { targetId: null, object: null } as Parameters<
      typeof findClosestGazeHit
    >[1];

    expect(findClosestGazeHit([{ object: pick, distance: 1 }], out)).toBe(true);
    expect(out.targetId).toBe('Seat_Lounge_02');
  });

  it('gaze engine classifies the hero collider as the hero target', () => {
    const collider = new THREE.Mesh();
    collider.name = 'Hero_Joseph_Plateau_Collider';
    collider.userData = { interactable: 'hero' };
    const out = { targetId: null, object: null } as Parameters<
      typeof findClosestGazeHit
    >[1];

    expect(findClosestGazeHit([{ object: collider, distance: 2 }], out)).toBe(true);
    expect(out.targetId).toBe('Hero_Joseph_Plateau_Collider');
  });

  it('mode switch resets an auto-walk to FREE and hides the marker', () => {
    const { rerender } = renderHook(
      ({ mode }: { mode: ExperienceMode }) => useResetLocomotionOnModeChange(mode),
      { initialProps: { mode: 'non-vr' as ExperienceMode } }
    );
    act(() => {
      useLocomotionStore.getState().dispatch({ type: 'FLOOR_TAP', x: 1, z: 2 });
    });
    expect(useLocomotionStore.getState().mode).toBe('AUTO_WALK');

    rerender({ mode: 'vr' });

    expect(useLocomotionStore.getState().mode).toBe('FREE');
    expect(useLocomotionStore.getState().target).toBeNull();
    expect(isMarkerVisible(useLocomotionStore.getState())).toBe(false);
  });

  it('mode switch resets a seat approach to FREE and never leaves it stuck in SEAT_PENDING', () => {
    const { rerender } = renderHook(
      ({ mode }: { mode: ExperienceMode }) => useResetLocomotionOnModeChange(mode),
      { initialProps: { mode: 'vr' as ExperienceMode } }
    );
    act(() => {
      useLocomotionStore.getState().dispatch({
        type: 'SEAT_APPROACH',
        seatId: COURTYARD_03,
        x: 0,
        z: 0,
      });
    });
    expect(useLocomotionStore.getState().mode).toBe('SEAT_APPROACH');

    rerender({ mode: 'non-vr' });

    expect(useLocomotionStore.getState().mode).toBe('FREE');
    expect(useLocomotionStore.getState().seatId).toBeNull();
  });
});

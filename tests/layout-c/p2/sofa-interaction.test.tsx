import React from 'react';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SofaInteraction } from '@/components/three/SofaInteraction';
import { SEAT_NODE_IDS, type GlbSeatNodeId, type SeatNodeId } from '@/lib/three/layoutCContract';
import type { LayoutCRegistry, SeatAnchorC, SeatAnchorMap } from '@/lib/three/layoutCRegistry';
import {
  type SeatPort,
  type SeatRequestOutcome,
  createLocalSeatPort,
  occupiedSeatIdsFromRemotes,
} from '@/lib/three/seatPort';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import { useLocomotionStore } from '@/stores/locomotionStore';
import { type RemotePlayerRecord, useMultiplayerStore } from '@/stores/multiplayerStore';
import { useNoticeStore } from '@/stores/noticeStore';

// Lounge_01 uses the GLB numbers from plan-02 (yaw -90°). The other nine seats
// only need distinct positions for these cases.
const seats = Object.fromEntries(
  SEAT_NODE_IDS.map((id, i): [GlbSeatNodeId, SeatAnchorC] => [
    id,
    id === 'Seat_Lounge_01'
      ? { id, position: [-18.7, 0.45, -13.9], nodeYaw: -Math.PI / 2 }
      : { id, position: [-10 + i, 0.45, -5], nodeYaw: 0 },
  ])
) as SeatAnchorMap;

// Only the seats record is read by SofaInteraction.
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

function dispatch(event: Parameters<ReturnType<typeof useLocomotionStore.getState>['dispatch']>[0]): void {
  act(() => {
    useLocomotionStore.getState().dispatch(event);
  });
}

describe('SofaInteraction seat flow (PRD FR-03, plan-02 Task 9)', () => {
  let unmount: () => void = () => {};

  beforeEach(() => {
    useExhibitionStore.setState({ layoutRegistry: registry, walkBounds: null });
    useLocomotionStore.getState().reset();
    useNoticeStore.setState({ notice: null });
    useMultiplayerStore.getState().reset();
  });

  afterEach(() => {
    unmount();
  });

  function mount(port: SeatPort, onCameraTransition = vi.fn()) {
    const view = render(
      React.createElement(SofaInteraction, {
        seatPort: port,
        onCameraTransition,
      })
    );
    unmount = view.unmount;
    return onCameraTransition;
  }

  it('renders one pick volume per seat node', () => {
    const { port } = makeFakePort();
    const view = render(
      React.createElement(SofaInteraction, {
        seatPort: port,
        onCameraTransition: vi.fn(),
      })
    );
    unmount = view.unmount;
    const { container } = view;
    expect(
      container.querySelectorAll('mesh[name^="SeatPick_"]').length
    ).toBe(10);
  });

  it('an occupied seat shows a toast and never requests the seat', () => {
    const { port, occupied } = makeFakePort();
    occupied.add('Seat_Lounge_01');
    mount(port);

    requestSeat('Seat_Lounge_01');

    expect(useNoticeStore.getState().notice?.text).toBe(
      'Kursi sudah ditempati pengunjung lain'
    );
    expect(useLocomotionStore.getState().mode).toBe('FREE');
    expect(port.request).not.toHaveBeenCalled();
  });

  it('a free seat starts the approach walk to the point in front of it', () => {
    const { port } = makeFakePort();
    mount(port);

    requestSeat('Seat_Lounge_01');

    const s = useLocomotionStore.getState();
    expect(s.mode).toBe('SEAT_APPROACH');
    expect(s.target?.x).toBeCloseTo(-18.15, 2);
    expect(s.target?.z).toBeCloseTo(-13.9, 2);
  });

  it('a grant seats the visitor and turns the camera to 1.18 m over 0.35 s', async () => {
    const { port, pending } = makeFakePort();
    const onTransition = mount(port);

    requestSeat('Seat_Lounge_01');
    dispatch({ type: 'ARRIVED' });
    expect(port.request).toHaveBeenCalledTimes(1);
    expect(port.request).toHaveBeenCalledWith('Seat_Lounge_01');

    await resolveRequest(pending, 'SEAT_GRANTED');

    expect(useLocomotionStore.getState().mode).toBe('SITTING');
    expect(onTransition).toHaveBeenCalledWith(
      expect.objectContaining({
        position: [-18.48, 1.18, -13.9],
        durationS: 0.35,
      })
    );
  });

  it('a denial returns to FREE with a toast', async () => {
    const { port, pending } = makeFakePort();
    mount(port);

    requestSeat('Seat_Lounge_01');
    dispatch({ type: 'ARRIVED' });
    await resolveRequest(pending, 'SEAT_DENIED');

    expect(useLocomotionStore.getState().mode).toBe('FREE');
    expect(useNoticeStore.getState().notice?.text).toBe(
      'Kursi baru saja ditempati pengunjung lain'
    );
  });

  it('a late grant is released and does not move the camera to the seat', async () => {
    const { port, pending } = makeFakePort();
    const onTransition = mount(port);

    requestSeat('Seat_Lounge_01');
    dispatch({ type: 'ARRIVED' });
    dispatch({ type: 'MANUAL_INPUT' });
    await resolveRequest(pending, 'SEAT_GRANTED');

    expect(port.release).toHaveBeenCalledWith('Seat_Lounge_01');
    expect(useLocomotionStore.getState().mode).toBe('FREE');
    expect(onTransition).not.toHaveBeenCalled();
  });

  it('standing up releases the seat and steps out to 1.6 m', async () => {
    const { port, pending } = makeFakePort();
    const onTransition = mount(port);
    requestSeat('Seat_Lounge_01');
    dispatch({ type: 'ARRIVED' });
    await resolveRequest(pending, 'SEAT_GRANTED');
    onTransition.mockClear();

    dispatch({ type: 'STAND_UP' });

    expect(port.release).toHaveBeenCalledTimes(1);
    expect(port.release).toHaveBeenCalledWith('Seat_Lounge_01');
    expect(onTransition).toHaveBeenCalledTimes(1);
    expect(onTransition.mock.calls[0][0].position[1]).toBe(1.6);
  });

  it('switching seats releases the old seat before the new approach starts', async () => {
    const { port, pending } = makeFakePort();
    mount(port);
    requestSeat('Seat_Lounge_01');
    dispatch({ type: 'ARRIVED' });
    await resolveRequest(pending, 'SEAT_GRANTED');

    const modesAtRelease: string[] = [];
    vi.mocked(port.release).mockImplementation(() => {
      modesAtRelease.push(useLocomotionStore.getState().mode);
    });

    requestSeat('Seat_Lounge_02');

    expect(modesAtRelease).toEqual(['FREE']);
    expect(useLocomotionStore.getState().mode).toBe('SEAT_APPROACH');
  });
});

describe('seatPort (plan-02 Task 9)', () => {
  beforeEach(() => {
    useMultiplayerStore.getState().reset();
  });

  it('a remote visitor sitting on a seat makes that seat occupied for us', () => {
    // Only pose.state and pose.seatId are read here; the rest of the record is not used.
    const remote = {
      pose: { id: 'r1', state: 'sitting', seatId: 'Seat_Courtyard_03' },
      activeBubble: null,
      lastChatAt: null,
    } as unknown as RemotePlayerRecord;
    useMultiplayerStore.setState({ remotePlayers: { r1: remote } });

    expect(createLocalSeatPort().isOccupiedByOther('Seat_Courtyard_03')).toBe(true);
    expect(
      occupiedSeatIdsFromRemotes({ r1: remote }).has('Seat_Courtyard_03')
    ).toBe(true);
  });

  it('request grants a free seat and publishes sitting; release publishes idle', async () => {
    const publish = vi.fn();
    const port = createLocalSeatPort(publish);

    await expect(port.request('Seat_Lounge_02')).resolves.toBe('SEAT_GRANTED');
    expect(publish).toHaveBeenLastCalledWith('sitting', 'Seat_Lounge_02');

    port.release('Seat_Lounge_02');
    expect(publish).toHaveBeenLastCalledWith('idle', null);
  });
});

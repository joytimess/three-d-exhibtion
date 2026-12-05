import { beforeEach, describe, expect, it } from 'vitest';
import {
  INITIAL_LOCOMOTION,
  type LocomotionEvent,
  type LocomotionState,
  isMarkerVisible,
  reduceLocomotion,
} from '@/lib/three/locomotionMachine';
import { useLocomotionStore } from '@/stores/locomotionStore';
import { useNoticeStore } from '@/stores/noticeStore';

const A = 'Seat_Lounge_01' as const;
const B = 'Seat_Lounge_02' as const;
const P = { x: 1, z: 2 };

const free: LocomotionState = { ...INITIAL_LOCOMOTION };
const autoWalk: LocomotionState = { mode: 'AUTO_WALK', target: P, seatId: null };
const approach: LocomotionState = { mode: 'SEAT_APPROACH', target: P, seatId: A };
const pending: LocomotionState = { mode: 'SEAT_PENDING', target: null, seatId: A };
const sitting: LocomotionState = { mode: 'SITTING', target: null, seatId: A };

describe('reduceLocomotion transition table', () => {
  it.each<[string, LocomotionState, LocomotionEvent, Partial<LocomotionState>]>([
    ['FREE + FLOOR_TAP', free, { type: 'FLOOR_TAP', ...P }, { mode: 'AUTO_WALK', target: P, seatId: null }],
    ['AUTO_WALK + FLOOR_TAP', autoWalk, { type: 'FLOOR_TAP', x: 5, z: 6 }, { mode: 'AUTO_WALK', target: { x: 5, z: 6 }, seatId: null }],
    ['SEAT_APPROACH + FLOOR_TAP', approach, { type: 'FLOOR_TAP', ...P }, { mode: 'AUTO_WALK', target: P, seatId: null }],
    ['SITTING + FLOOR_TAP', sitting, { type: 'FLOOR_TAP', ...P }, { mode: 'FREE', target: null, seatId: null }],
    ['FREE + SEAT_APPROACH', free, { type: 'SEAT_APPROACH', seatId: A, ...P }, { mode: 'SEAT_APPROACH', target: P, seatId: A }],
    ['AUTO_WALK + SEAT_APPROACH', autoWalk, { type: 'SEAT_APPROACH', seatId: A, ...P }, { mode: 'SEAT_APPROACH', target: P, seatId: A }],
    ['SEAT_APPROACH + SEAT_APPROACH', approach, { type: 'SEAT_APPROACH', seatId: B, ...P }, { mode: 'SEAT_APPROACH', target: P, seatId: B }],
    ['AUTO_WALK + MANUAL_INPUT', autoWalk, { type: 'MANUAL_INPUT' }, { mode: 'FREE', target: null, seatId: null }],
    ['SEAT_APPROACH + MANUAL_INPUT', approach, { type: 'MANUAL_INPUT' }, { mode: 'FREE', target: null, seatId: null }],
    ['SEAT_PENDING + MANUAL_INPUT', pending, { type: 'MANUAL_INPUT' }, { mode: 'FREE', target: null, seatId: null }],
    ['SITTING + MANUAL_INPUT', sitting, { type: 'MANUAL_INPUT' }, { mode: 'FREE', target: null, seatId: null }],
    ['AUTO_WALK + ARRIVED', autoWalk, { type: 'ARRIVED' }, { mode: 'FREE', target: null, seatId: null }],
    ['AUTO_WALK + BLOCKED', autoWalk, { type: 'BLOCKED' }, { mode: 'FREE', target: null, seatId: null }],
    ['SEAT_APPROACH + ARRIVED', approach, { type: 'ARRIVED' }, { mode: 'SEAT_PENDING', seatId: A }],
    ['SEAT_APPROACH + BLOCKED', approach, { type: 'BLOCKED' }, { mode: 'FREE', target: null, seatId: null }],
    ['SEAT_PENDING + SEAT_GRANTED (same seat)', pending, { type: 'SEAT_GRANTED', seatId: A }, { mode: 'SITTING', seatId: A }],
    ['SEAT_PENDING + SEAT_DENIED', pending, { type: 'SEAT_DENIED' }, { mode: 'FREE', target: null, seatId: null }],
    ['SITTING + STAND_UP', sitting, { type: 'STAND_UP' }, { mode: 'FREE', target: null, seatId: null }],
    ['SITTING + RESET', sitting, { type: 'RESET' }, { mode: 'FREE', target: null, seatId: null }],
  ])('%s', (_label, from, event, expected) => {
    expect(reduceLocomotion(from, event)).toMatchObject(expected);
  });

  it('ignores grant for other seat', () => {
    expect(reduceLocomotion(pending, { type: 'SEAT_GRANTED', seatId: B })).toEqual(pending);
  });

  it('seat intent while sitting leaves the state unchanged (stand-then-approach is SofaInteraction)', () => {
    expect(reduceLocomotion(sitting, { type: 'SEAT_APPROACH', seatId: B, ...P })).toEqual(sitting);
  });

  it('ignores arrival when free', () => {
    expect(reduceLocomotion(free, { type: 'ARRIVED' })).toEqual(free);
  });

  it('marker is visible only during AUTO_WALK and SEAT_APPROACH', () => {
    expect(isMarkerVisible(autoWalk)).toBe(true);
    expect(isMarkerVisible(approach)).toBe(true);
    expect(isMarkerVisible(free)).toBe(false);
    expect(isMarkerVisible(pending)).toBe(false);
    expect(isMarkerVisible(sitting)).toBe(false);
  });
});

describe('stores', () => {
  beforeEach(() => {
    useLocomotionStore.getState().reset();
    useNoticeStore.setState({ notice: null });
  });

  it('requestSeatIntent increments token', () => {
    useLocomotionStore.getState().requestSeatIntent(A);
    const first = useLocomotionStore.getState().seatIntent?.token ?? -1;
    useLocomotionStore.getState().requestSeatIntent(A);
    expect(useLocomotionStore.getState().seatIntent?.token).toBe(first + 1);
  });

  it('dispatch updates mode through the reducer', () => {
    useLocomotionStore.getState().dispatch({ type: 'FLOOR_TAP', ...P });
    expect(useLocomotionStore.getState().mode).toBe('AUTO_WALK');
  });

  it('showNotice twice raises the id, and clearNotice of the old id keeps the new notice', () => {
    useNoticeStore.getState().showNotice('satu');
    const oldId = useNoticeStore.getState().notice?.id ?? -1;
    useNoticeStore.getState().showNotice('dua');
    const newNotice = useNoticeStore.getState().notice;
    expect(newNotice?.id).toBeGreaterThan(oldId);
    useNoticeStore.getState().clearNotice(oldId);
    expect(useNoticeStore.getState().notice).toEqual(newNotice);
  });
});

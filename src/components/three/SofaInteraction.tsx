'use client';

import { useEffect, useRef } from 'react';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import {
  type LocomotionStore,
  useLocomotionStore,
} from '@/stores/locomotionStore';
import { useNoticeStore } from '@/stores/noticeStore';
import type { SeatNodeId } from '@/lib/three/layoutCContract';
import { computeFootprintYaw } from '@/lib/three/locomotion';
import {
  SIT_TRANSITION_S,
  computeSeatApproachPoint,
  computeSeatPickVolume,
  computeSeatStandPose,
  computeSitCameraPose,
} from '@/lib/three/seatFlow';
import type { SeatPort } from '@/lib/three/seatPort';

export interface CameraTransitionRequest {
  position: [number, number, number];
  /** Omitted when the visitor walked off the seat; they keep the heading they had. */
  yaw?: number;
  durationS: number;
}

export interface SofaInteractionProps {
  seatPort: SeatPort;
  onCameraTransition: (req: CameraTransitionRequest) => void;
  /**
   * 'walk' (default, non-VR): the visitor walks to the approach point, and arrival
   * requests the seat. 'teleport' (VR gaze): arrival is immediate, so the request
   * starts from the intent alone.
   */
  approachMode?: 'walk' | 'teleport';
}

const OCCUPIED_TEXT = 'Kursi sudah ditempati pengunjung lain';
const DENIED_TEXT = 'Kursi baru saja ditempati pengunjung lain';

/**
 * Seat flow Option A (plan-02 Task 9). A tap on a pick volume approaches the
 * seat; arrival requests it from the port; a grant sits the visitor down; a
 * stand-up releases it. There are no DOM listeners here: NonVrControls raycasts
 * and calls requestSeatIntent.
 */
export function SofaInteraction({
  seatPort,
  onCameraTransition,
  approachMode = 'walk',
}: SofaInteractionProps) {
  const registry = useExhibitionStore((s) => s.layoutRegistry);
  const seatIntent = useLocomotionStore((s) => s.seatIntent);

  const portRef = useRef(seatPort);
  portRef.current = seatPort;
  const transitionRef = useRef(onCameraTransition);
  transitionRef.current = onCameraTransition;
  const approachRef = useRef(approachMode);
  approachRef.current = approachMode;
  const requestTokenRef = useRef(0);

  // A tap on a seat: refuse if occupied, otherwise stand up from any other seat and approach.
  useEffect(() => {
    if (!seatIntent) return;
    const seat = useExhibitionStore.getState().layoutRegistry?.seats[
      seatIntent.seatId
    ];
    if (!seat) return;

    if (portRef.current.isOccupiedByOther(seat.id)) {
      useNoticeStore.getState().showNotice(OCCUPIED_TEXT);
      return;
    }

    const loc = useLocomotionStore.getState();
    if (loc.mode === 'SITTING' && loc.seatId === seat.id) return;
    if (loc.mode === 'SITTING') {
      // The subscription below releases the old seat before this dispatch runs.
      loc.dispatch({ type: 'STAND_UP' });
    }

    const approach = computeSeatApproachPoint(seat);
    // Point the footprint marker toward the seat as the visitor approaches.
    const approachYaw = computeFootprintYaw(
      approach.x,
      approach.z,
      seat.position[0],
      seat.position[2]
    );
    useLocomotionStore.getState().dispatch({
      type: 'SEAT_APPROACH',
      seatId: seat.id,
      x: approach.x,
      z: approach.z,
      yaw: approachYaw,
    });
    // Teleport mode has no walk to wait for: arrival is immediate, which moves the
    // state to SEAT_PENDING and lets the subscription below request the seat.
    if (approachRef.current === 'teleport') {
      useLocomotionStore.getState().dispatch({ type: 'ARRIVED' });
    }
  }, [seatIntent]);

  // Mode transitions drive the port: request on arrival; release and stand on leaving a seat.
  useEffect(() => {
    const beginRequest = (seatId: SeatNodeId) => {
      const token = ++requestTokenRef.current;
      void portRef.current.request(seatId).then((outcome) => {
        const now = useLocomotionStore.getState();
        const isCurrent = token === requestTokenRef.current;
        const stillPending =
          isCurrent && now.mode === 'SEAT_PENDING' && now.seatId === seatId;

        if (outcome === 'SEAT_GRANTED') {
          if (!stillPending) {
            portRef.current.release(seatId);
            return;
          }
          now.dispatch({ type: 'SEAT_GRANTED', seatId });
          const seat = useExhibitionStore.getState().layoutRegistry?.seats[seatId];
          if (seat) {
            transitionRef.current({
              ...computeSitCameraPose(seat),
              durationS: SIT_TRANSITION_S,
            });
          }
          return;
        }

        if (stillPending) {
          now.dispatch({ type: 'SEAT_DENIED' });
          useNoticeStore.getState().showNotice(DENIED_TEXT);
        }
      });
    };

    const endSeat = (
      seatId: SeatNodeId,
      cause: LocomotionStore['lastEventType']
    ) => {
      portRef.current.release(seatId);
      const seat = useExhibitionStore.getState().layoutRegistry?.seats[seatId];
      if (!seat) return;
      const pose = computeSeatStandPose(
        seat,
        useExhibitionStore.getState().walkBounds
      );
      transitionRef.current({
        position: pose.position,
        yaw: cause === 'MANUAL_INPUT' ? undefined : pose.yaw,
        durationS: SIT_TRANSITION_S,
      });
    };

    const unsubscribe = useLocomotionStore.subscribe((state, prev) => {
      if (
        state.mode === 'SEAT_PENDING' &&
        prev.mode !== 'SEAT_PENDING' &&
        state.seatId
      ) {
        beginRequest(state.seatId);
      }
      if (prev.mode === 'SITTING' && state.mode !== 'SITTING' && prev.seatId) {
        endSeat(prev.seatId, state.lastEventType);
      }
    });
    return unsubscribe;
  }, []);

  const seats = registry
    ? Object.values(registry.seats).filter((s): s is NonNullable<typeof s> => Boolean(s))
    : [];

  return (
    <group name="Seat_Picks">
      {seats.map((seat) => {
        const vol = computeSeatPickVolume(seat);
        return (
          <mesh
            key={seat.id}
            name={`SeatPick_${seat.id}`}
            position={vol.position}
            rotation={[0, vol.rotationY, 0]}
            castShadow={false}
            receiveShadow={false}
            userData={{ interactable: 'seat', seatId: seat.id, gazeTargetId: seat.id }}
          >
            <boxGeometry args={vol.size} />
            {/* Same invisible-but-raycastable material as makeInvisibleRaycastable (plan-01 Task 3). */}
            <meshBasicMaterial
              transparent
              opacity={0}
              depthWrite={false}
              colorWrite={false}
            />
          </mesh>
        );
      })}
    </group>
  );
}

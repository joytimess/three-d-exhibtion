'use client';

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { STANDING_EYE_HEIGHT } from '@/lib/constants/exhibition';
import { type CameraTween, sampleCameraTween } from '@/lib/three/cameraTween';
import { getCameraSegmentIndex } from '@/lib/three/layout';
import { clampWalkBounds } from '@/lib/three/layoutC';
import {
  ARRIVAL_EPSILON_M,
  COLLISION_PROBE_HEIGHTS_M,
  TAP_MAX_MOVE_PX,
  WALK_SPEED_MPS,
  type CollisionProbe,
  type StuckTracker,
  createStuckTracker,
  computeFootprintYaw,
  isTapGesture,
  isTypingTarget,
  keyboardAxes,
  moveVectorFromAxes,
  resolveCollisionMove,
  stepToward,
  updateStuckTracker,
} from '@/lib/three/locomotion';
import {
  type IntentHit,
  type PointerIntent,
  resolvePointerIntent,
} from '@/lib/three/pointerIntent';
import { clampFrameDelta } from '@/lib/three/rpm';
import {
  SEAT_TRIGGER_DISTANCE_M,
  SIT_TRANSITION_S,
  horizontalDistance,
} from '@/lib/three/seatFlow';
import {
  useExhibitionStore,
  type CameraPose,
} from '@/stores/exhibitionStore';
import { useLocomotionStore } from '@/stores/locomotionStore';
import { useNoticeStore } from '@/stores/noticeStore';

/** Booth and hero taps are handed to the inspect flow (PRD FR-04). */
export type InspectIntent = Extract<
  PointerIntent,
  { kind: 'booth' } | { kind: 'hero' }
>;

export interface ForcedCameraTarget {
  position: [number, number, number];
  yaw?: number;
  instant?: boolean;
  /** Tween length for non-instant moves (default SIT_TRANSITION_S = 0.35 s). */
  durationS?: number;
  token: number;
}

export interface NonVrControlsProps {
  enabled: boolean;
  /** Initial camera heading (radians, Euler YXZ). Falls back to camera quaternion. */
  initialYaw?: number;
  forcedTarget?: ForcedCameraTarget | null;
  onPoseChange?: (pose: CameraPose) => void;
  onMovementStateChange?: (isMoving: boolean) => void;
  onInspectIntent?: (intent: InspectIntent) => void;
}

const LOOK_SENSITIVITY = 0.004;
const MAX_PITCH_RAD = 1.2;
const JOYSTICK_DEADZONE = 0.05;
/** Frame displacement above this counts as moving (PRD FR-02). */
const MOVED_EPSILON_M = 1e-4;
const BLOCKED_NOTICE = 'Jalur terhalang, coba titik lain';
const HOVER_RAYCAST_INTERVAL_S = 0.04;
/** Arriving near a seat's furniture edge triggers sitting cleanly without collider deadlocks. */
const SEAT_APPROACH_ARRIVAL_M = 1.05;
const BENCH_APPROACH_ARRIVAL_M = 1.55;
const SEAT_STUCK_ARRIVAL_M = 1.65;

interface PointerGesture {
  startX: number;
  startY: number;
  startT: number;
  lastX: number;
  lastY: number;
  rotating: boolean;
}

interface HoverPointerState {
  clientX: number;
  clientY: number;
  inside: boolean;
  dirty: boolean;
  elapsed: number;
}

export function applyNonVrTouchAction(domElement: HTMLElement): () => void {
  const previous = domElement.style.touchAction;
  domElement.style.touchAction = 'none';
  return () => {
    domElement.style.touchAction = previous;
  };
}

function clampUnit(v: number): number {
  return Math.max(-1, Math.min(1, v));
}

function eventElement(target: EventTarget | null): Element | null {
  return target instanceof Element ? target : null;
}

/**
 * Ray probe against the single Collider_Wall mesh at three heights (PRD FR-02).
 * Without a registry nothing blocks, so the visitor is never trapped by a
 * missing contract.
 */
function createWallProbe(
  raycaster: THREE.Raycaster,
  origin: THREE.Vector3,
  dir: THREE.Vector3
): CollisionProbe {
  return (ox, oz, dx, dz, maxDistance) => {
    const wall = useExhibitionStore.getState().layoutRegistry?.colliderWall;
    if (!wall) return false;
    dir.set(dx, 0, dz);
    raycaster.far = maxDistance;
    for (const y of COLLISION_PROBE_HEIGHTS_M) {
      origin.set(ox, y, oz);
      raycaster.set(origin, dir);
      if (raycaster.intersectObject(wall, false).length > 0) return true;
    }
    return false;
  };
}

export function NonVrControls({
  enabled,
  initialYaw,
  forcedTarget = null,
  onPoseChange,
  onMovementStateChange,
  onInspectIntent,
}: NonVrControlsProps): null {
  const { camera, gl, scene } = useThree();
  const activeModal = useExhibitionStore((s) => s.activeModal);
  const cameraReturnPose = useExhibitionStore((s) => s.cameraReturnPose);

  const yawRef = useRef<number | null>(null);
  if (yawRef.current === null) {
    if (typeof initialYaw === 'number' && Number.isFinite(initialYaw)) {
      yawRef.current = initialYaw;
    } else {
      const initEuler = new THREE.Euler(0, 0, 0, 'YXZ').setFromQuaternion(
        camera.quaternion,
        'YXZ'
      );
      yawRef.current = initEuler.y;
    }
  }
  const pitchRef = useRef(0);
  const tweenRef = useRef<CameraTween | null>(null);
  const lastForcedTokenRef = useRef<number | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const pointerRef = useRef<PointerGesture | null>(null);
  const hoverRef = useRef<HoverPointerState>({
    clientX: 0,
    clientY: 0,
    inside: false,
    dirty: false,
    elapsed: 0,
  });
  const stuckRef = useRef<StuckTracker | null>(null);
  const stuckTargetRef = useRef<object | null>(null);
  const wasMovingRef = useRef(false);
  const lastReportedSegmentRef = useRef(-1);
  const prevModalRef = useRef(activeModal);
  const onPoseChangeRef = useRef(onPoseChange);
  onPoseChangeRef.current = onPoseChange;
  const onMovementStateChangeRef = useRef(onMovementStateChange);
  onMovementStateChangeRef.current = onMovementStateChange;
  const onInspectIntentRef = useRef(onInspectIntent);
  onInspectIntentRef.current = onInspectIntent;

  // Keep wall collision raycaster strictly isolated from pointer raycaster so
  // short-range wall probes (~0.39 m) can NEVER truncate mouse clicks/hover.
  const scratch = useMemo(() => {
    const wallRaycaster = new THREE.Raycaster();
    const pointerRaycaster = new THREE.Raycaster();
    const probeOrigin = new THREE.Vector3();
    const probeDir = new THREE.Vector3();
    return {
      wallRaycaster,
      pointerRaycaster,
      ndc: new THREE.Vector2(),
      euler: new THREE.Euler(0, 0, 0, 'YXZ'),
      prevPos: new THREE.Vector3(),
      probe: createWallProbe(wallRaycaster, probeOrigin, probeDir),
      hits: [] as IntentHit[],
      pose: {
        position: [0, STANDING_EYE_HEIGHT, 0] as [number, number, number],
        yaw: 0,
        pitch: 0,
      } satisfies CameraPose,
    };
  }, []);

  // Ensure the camera faces the initial spawn heading immediately on mount.
  useEffect(() => {
    if (typeof initialYaw !== 'number' || !Number.isFinite(initialYaw)) return;
    if (lastForcedTokenRef.current !== null) return;
    yawRef.current = initialYaw;
    pitchRef.current = 0;
    scratch.euler.set(0, initialYaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(scratch.euler);
  }, [initialYaw, camera, scratch]);

  // Apply explicit camera transitions (sit/stand). Non-instant moves are timed
  // tweens; instant moves snap and cancel any tween still running.
  useEffect(() => {
    if (!forcedTarget || forcedTarget.token === lastForcedTokenRef.current) {
      return;
    }
    lastForcedTokenRef.current = forcedTarget.token;
    if (forcedTarget.instant) {
      tweenRef.current = null;
      camera.position.set(
        forcedTarget.position[0],
        forcedTarget.position[1],
        forcedTarget.position[2]
      );
      if (
        typeof forcedTarget.yaw === 'number' &&
        Number.isFinite(forcedTarget.yaw)
      ) {
        yawRef.current = forcedTarget.yaw;
        pitchRef.current = 0;
      }
      scratch.euler.set(pitchRef.current, yawRef.current ?? 0, 0, 'YXZ');
      camera.quaternion.setFromEuler(scratch.euler);
      const store = useExhibitionStore.getState();
      const nextSeg = getCameraSegmentIndex(
        camera.position.z,
        store.segmentCount
      );
      lastReportedSegmentRef.current = nextSeg;
      store.updateCameraZ(camera.position.z);
      return;
    }

    // Timed tween (0.35 s by default). Yaw turns the short way.
    const toYaw =
      typeof forcedTarget.yaw === 'number' && Number.isFinite(forcedTarget.yaw)
        ? forcedTarget.yaw
        : null;
    tweenRef.current = {
      fromPos: camera.position.clone(),
      toPos: new THREE.Vector3(
        forcedTarget.position[0],
        forcedTarget.position[1],
        forcedTarget.position[2]
      ),
      fromYaw: yawRef.current ?? 0,
      toYaw,
      elapsed: 0,
      duration: forcedTarget.durationS ?? SIT_TRANSITION_S,
    };
    if (toYaw !== null) {
      pitchRef.current = 0;
    }
  }, [forcedTarget, camera, scratch]);

  // Restore camera pose when closing Poster or 3D Inspection modal
  useEffect(() => {
    const wasInspecting = prevModalRef.current !== 'none';
    prevModalRef.current = activeModal;

    if (wasInspecting && activeModal === 'none' && cameraReturnPose) {
      tweenRef.current = null;
      camera.position.set(
        cameraReturnPose.position[0],
        cameraReturnPose.position[1],
        cameraReturnPose.position[2]
      );
      yawRef.current = cameraReturnPose.yaw;
      pitchRef.current = cameraReturnPose.pitch;
      scratch.euler.set(pitchRef.current, yawRef.current, 0, 'YXZ');
      camera.quaternion.setFromEuler(scratch.euler);
    }
  }, [activeModal, cameraReturnPose, camera, scratch]);

  // Keyboard: WASD and arrows. Keys typed into a text field never move the visitor.
  useEffect(() => {
    if (!enabled) return;
    const keys = keysRef.current;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        isTypingTarget(document.activeElement) ||
        isTypingTarget(eventElement(event.target))
      ) {
        return;
      }
      keys.add(event.code);
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      keys.delete(event.code);
    };
    const handleFocusIn = (event: FocusEvent) => {
      if (isTypingTarget(eventElement(event.target))) keys.clear();
    };
    const handleBlur = () => {
      keys.clear();
    };
    const handleVisibilityChange = () => {
      if (document.hidden) keys.clear();
    };
    const handleContextMenu = () => {
      keys.clear();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('focusin', handleFocusIn);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('contextmenu', handleContextMenu);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('focusin', handleFocusIn);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('contextmenu', handleContextMenu);
      keys.clear();
    };
  }, [enabled]);

  // Pointer: drag turns the view; moving mouse previews a forward-facing
  // footprint on walkable floor; a short, still press resolves to one intent.
  useEffect(() => {
    const domElement = gl.domElement;
    const hover = hoverRef.current;
    if (!enabled || !domElement) {
      pointerRef.current = null;
      hover.inside = false;
      hover.dirty = false;
      useLocomotionStore.getState().setHoverFloor(null);
      return;
    }

    const previousCursor = domElement.style.cursor;

    const raycastAtClientPoint = (clientX: number, clientY: number): PointerIntent => {
      const rect = domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return { kind: 'none' };
      scratch.ndc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      scratch.pointerRaycaster.near = 0;
      scratch.pointerRaycaster.far = Infinity;
      scratch.pointerRaycaster.setFromCamera(scratch.ndc, camera);
      const intersections = scratch.pointerRaycaster.intersectObjects(
        scene.children,
        true
      );
      scratch.hits.length = 0;
      for (const hit of intersections) {
        scratch.hits.push({
          object: hit.object,
          point: hit.point,
          distance: hit.distance,
        });
      }
      return resolvePointerIntent(scratch.hits);
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      pointerRef.current = {
        startX: event.clientX,
        startY: event.clientY,
        startT: performance.now(),
        lastX: event.clientX,
        lastY: event.clientY,
        rotating: false,
      };
    };

    const handleCanvasPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const hover = hoverRef.current;
      hover.clientX = event.clientX;
      hover.clientY = event.clientY;
      hover.inside = true;
      hover.dirty = true;
    };

    const handleCanvasPointerLeave = () => {
      hoverRef.current.inside = false;
      hoverRef.current.dirty = false;
      useLocomotionStore.getState().setHoverFloor(null);
      if (!pointerRef.current?.rotating) {
        domElement.style.cursor = previousCursor;
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      const gesture = pointerRef.current;
      if (!gesture) return;
      if (
        !gesture.rotating &&
        Math.hypot(
          event.clientX - gesture.startX,
          event.clientY - gesture.startY
        ) > TAP_MAX_MOVE_PX
      ) {
        gesture.rotating = true;
        useLocomotionStore.getState().setHoverFloor(null);
        domElement.style.cursor = 'grabbing';
      }
      if (gesture.rotating) {
        yawRef.current =
          (yawRef.current ?? 0) - (event.clientX - gesture.lastX) * LOOK_SENSITIVITY;
        pitchRef.current = Math.min(
          MAX_PITCH_RAD,
          Math.max(
            -MAX_PITCH_RAD,
            pitchRef.current - (event.clientY - gesture.lastY) * LOOK_SENSITIVITY
          )
        );
      }
      gesture.lastX = event.clientX;
      gesture.lastY = event.clientY;
    };

    const handlePointerUp = (event: PointerEvent) => {
      const gesture = pointerRef.current;
      pointerRef.current = null;
      if (!gesture) return;

      if (gesture.rotating) {
        domElement.style.cursor = 'grab';
        hoverRef.current.dirty = hoverRef.current.inside;
      }

      const durationMs = performance.now() - gesture.startT;
      if (
        !isTapGesture(
          durationMs,
          event.clientX - gesture.startX,
          event.clientY - gesture.startY
        )
      ) {
        return;
      }

      const intent = raycastAtClientPoint(event.clientX, event.clientY);
      if (intent.kind === 'floor') {
        const footprintYaw = computeFootprintYaw(
          camera.position.x,
          camera.position.z,
          intent.x,
          intent.z,
          yawRef.current ?? 0
        );
        useLocomotionStore.getState().dispatch({
          type: 'FLOOR_TAP',
          x: intent.x,
          z: intent.z,
          yaw: footprintYaw,
        });
      } else if (intent.kind === 'seat') {
        useLocomotionStore.getState().requestSeatIntent(intent.seatId);
      } else if (intent.kind === 'booth' || intent.kind === 'hero') {
        onInspectIntentRef.current?.(intent);
      }
    };

    const handlePointerCancel = () => {
      pointerRef.current = null;
      domElement.style.cursor = previousCursor;
    };

    const restoreTouchAction = applyNonVrTouchAction(domElement);

    domElement.addEventListener('pointerdown', handlePointerDown);
    domElement.addEventListener('pointermove', handleCanvasPointerMove);
    domElement.addEventListener('pointerleave', handleCanvasPointerLeave);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);

    return () => {
      restoreTouchAction();
      domElement.style.cursor = previousCursor;
      hover.inside = false;
      hover.dirty = false;
      useLocomotionStore.getState().setHoverFloor(null);
      domElement.removeEventListener('pointerdown', handlePointerDown);
      domElement.removeEventListener('pointermove', handleCanvasPointerMove);
      domElement.removeEventListener('pointerleave', handleCanvasPointerLeave);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [enabled, gl, camera, scene, scratch]);

  useFrame((_, rawDelta) => {
    if (!enabled) return;

    const dt = clampFrameDelta(rawDelta);
    const cam = camera.position;
    scratch.prevPos.copy(cam);

    // Priority 1: a running tween owns the camera for this frame.
    const tween = tweenRef.current;
    if (tween) {
      tween.elapsed += dt;
      const sample = sampleCameraTween(tween, cam);
      if (sample.yaw !== null) yawRef.current = sample.yaw;
      if (sample.done) tweenRef.current = null;
    } else {
      updateLocomotion(dt);
    }

    const currentYaw = yawRef.current ?? 0;
    scratch.euler.set(pitchRef.current, currentYaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(scratch.euler);

    const isMoving = cam.distanceTo(scratch.prevPos) > MOVED_EPSILON_M;
    if (isMoving !== wasMovingRef.current) {
      wasMovingRef.current = isMoving;
      onMovementStateChangeRef.current?.(isMoving);
    }

    // Update desktop floor hover footprint (throttled ~25 Hz, zero allocations).
    updateHoverFootprint(dt, isMoving, currentYaw);

    const store = useExhibitionStore.getState();
    const nextSeg = getCameraSegmentIndex(cam.z, store.segmentCount);
    if (nextSeg !== lastReportedSegmentRef.current) {
      lastReportedSegmentRef.current = nextSeg;
      store.updateCameraZ(cam.z);
    }

    const poseCb = onPoseChangeRef.current;
    if (poseCb) {
      scratch.pose.position[0] = cam.x;
      scratch.pose.position[1] = cam.y;
      scratch.pose.position[2] = cam.z;
      scratch.pose.yaw = currentYaw;
      scratch.pose.pitch = pitchRef.current;
      poseCb(scratch.pose);
    }
  });

  function updateHoverFootprint(dt: number, isMoving: boolean, currentYaw: number): void {
    const hover = hoverRef.current;
    const domElement = gl.domElement;
    if (!hover.inside || !domElement || pointerRef.current?.rotating) return;

    hover.elapsed += dt;
    if (hover.elapsed < HOVER_RAYCAST_INTERVAL_S) return;
    if (!hover.dirty && !isMoving) return;

    hover.elapsed = 0;
    hover.dirty = false;

    const rect = domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    scratch.ndc.set(
      ((hover.clientX - rect.left) / rect.width) * 2 - 1,
      -((hover.clientY - rect.top) / rect.height) * 2 + 1
    );
    scratch.pointerRaycaster.near = 0;
    scratch.pointerRaycaster.far = Infinity;
    scratch.pointerRaycaster.setFromCamera(scratch.ndc, camera);
    const intersections = scratch.pointerRaycaster.intersectObjects(
      scene.children,
      true
    );
    scratch.hits.length = 0;
    for (const hit of intersections) {
      scratch.hits.push({
        object: hit.object,
        point: hit.point,
        distance: hit.distance,
      });
    }

    const intent = resolvePointerIntent(scratch.hits);
    const loc = useLocomotionStore.getState();

    if (intent.kind === 'floor') {
      domElement.style.cursor = 'pointer';
      if (loc.mode === 'FREE' || loc.mode === 'SITTING') {
        const yaw = computeFootprintYaw(
          camera.position.x,
          camera.position.z,
          intent.x,
          intent.z,
          currentYaw
        );
        loc.setHoverFloor({ x: intent.x, z: intent.z, yaw });
      } else {
        loc.setHoverFloor(null);
      }
      return;
    }

    loc.setHoverFloor(null);
    domElement.style.cursor =
      intent.kind === 'seat' || intent.kind === 'booth' || intent.kind === 'hero'
        ? 'pointer'
        : 'grab';
  }

  /** Move by one step, sliding along walls and clamped to the walk bounds. */
  function applyMove(stepX: number, stepZ: number): void {
    const cam = camera.position;
    const resolved = resolveCollisionMove(
      cam.x,
      cam.z,
      stepX,
      stepZ,
      scratch.probe
    );
    let nx = cam.x + resolved.dx;
    let nz = cam.z + resolved.dz;
    const bounds = useExhibitionStore.getState().walkBounds;
    if (bounds) {
      const clamped = clampWalkBounds(nx, nz, bounds);
      nx = clamped.x;
      nz = clamped.z;
    }
    cam.x = nx;
    cam.z = nz;
  }

  /** Priority 2-5 of the per-frame rules (PRD FR-02, plan-02 Task 6). */
  function updateLocomotion(dt: number): void {
    const loc = useLocomotionStore.getState();
    const cam = camera.position;
    if (loc.mode !== 'SITTING') cam.y = STANDING_EYE_HEIGHT;

    const kb = keyboardAxes(keysRef.current);
    const forward = clampUnit(kb.forward + loc.joystick.y);
    const strafe = clampUnit(kb.strafe + loc.joystick.x);
    const hasManual = Math.abs(forward) + Math.abs(strafe) > JOYSTICK_DEADZONE;
    const mode = loc.mode;

    // Seated or waiting for a seat: no translation; manual input hands control back.
    if (mode === 'SITTING' || mode === 'SEAT_PENDING') {
      if (hasManual) loc.dispatch({ type: 'MANUAL_INPUT' });
      return;
    }

    if (hasManual) {
      if (mode === 'AUTO_WALK' || mode === 'SEAT_APPROACH') {
        loc.dispatch({ type: 'MANUAL_INPUT' });
      }
      const dir = moveVectorFromAxes(forward, strafe, yawRef.current ?? 0);
      const step = WALK_SPEED_MPS * dt;
      applyMove(dir.x * step, dir.z * step);
      return;
    }

    if (mode === 'AUTO_WALK' || mode === 'SEAT_APPROACH') {
      updateAutoWalk(mode, dt);
    }
  }

  function updateAutoWalk(
    mode: 'AUTO_WALK' | 'SEAT_APPROACH',
    dt: number
  ): void {
    const loc = useLocomotionStore.getState();
    const cam = camera.position;
    const target = loc.target;
    if (!target) {
      loc.dispatch({ type: 'BLOCKED' });
      return;
    }

    let tracker = stuckRef.current;
    if (!tracker || stuckTargetRef.current !== target) {
      tracker = createStuckTracker(cam.x, cam.z);
      stuckRef.current = tracker;
      stuckTargetRef.current = target;
    }

    const step = stepToward(cam.x, cam.z, target.x, target.z, WALK_SPEED_MPS, dt);
    applyMove(step.x - cam.x, step.z - cam.z);

    if (Math.hypot(cam.x - target.x, cam.z - target.z) <= ARRIVAL_EPSILON_M) {
      loc.dispatch({ type: 'ARRIVED' });
      return;
    }

    if (mode === 'SEAT_APPROACH') {
      const registry = useExhibitionStore.getState().layoutRegistry;
      const seat =
        registry && loc.seatId ? registry.seats[loc.seatId] : null;
      const arrivalDist = seat?.id.startsWith('Seat_Bench_')
        ? BENCH_APPROACH_ARRIVAL_M
        : SEAT_APPROACH_ARRIVAL_M;
      if (
        seat &&
        horizontalDistance(cam.x, cam.z, seat.position[0], seat.position[2]) <=
          arrivalDist
      ) {
        loc.dispatch({ type: 'ARRIVED' });
        return;
      }
    }

    if (!updateStuckTracker(tracker, cam.x, cam.z, dt)) return;

    if (mode === 'SEAT_APPROACH') {
      const registry = useExhibitionStore.getState().layoutRegistry;
      const seat =
        registry && loc.seatId ? registry.seats[loc.seatId] : null;
      if (
        seat &&
        horizontalDistance(cam.x, cam.z, seat.position[0], seat.position[2]) <=
          Math.max(SEAT_TRIGGER_DISTANCE_M, SEAT_STUCK_ARRIVAL_M)
      ) {
        loc.dispatch({ type: 'ARRIVED' });
        return;
      }
    }

    loc.dispatch({ type: 'BLOCKED' });
    useNoticeStore.getState().showNotice(BLOCKED_NOTICE);
  }

  return null;
}

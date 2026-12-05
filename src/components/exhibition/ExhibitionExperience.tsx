'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import * as THREE from 'three';
import {
  LAYOUT_C_SPAWN,
  STANDING_EYE_HEIGHT,
} from '@/lib/constants/exhibition';
import {
  computeFrontOfBoothPose,
  resolveDeepLinkSpawnPose,
} from '@/lib/exhibition/directory';
import { mapBoothsToSlots } from '@/lib/exhibition/slotMapping';
import { routeInspectIntent } from '@/lib/exhibition/heroExhibit';
import {
  HERO_WORLD_POSITION,
  TOO_FAR_NOTICE,
  findFacingProximityTarget,
  isInspectIntentInRange,
  type ProximityTarget,
} from '@/lib/exhibition/proximity';
import {
  buildPreTourManifest,
  buildWorkPreTourItems,
} from '@/lib/loading/preTour';
import {
  computeFrontOfSlotPose,
  distanceXZ,
  getBoothLoadZoneByDistance,
  type DistanceLoadZone,
} from '@/lib/three/layoutC';
import {
  AVATAR_PRESETS,
  DEFAULT_AVATAR_PRESET_ID,
  resolveAvatarPreset,
} from '@/lib/multiplayer/avatarPresets';
import {
  ROOM_PREFIX,
  sanitizeNickname,
  type PlayerPosePayload,
} from '@/lib/multiplayer/protocol';
import { ExhibitionRealtimeClient } from '@/lib/multiplayer/realtimeClient';
import type { AvatarState } from '@/lib/multiplayer/protocol';
import {
  createLocalSeatPort,
  occupiedSeatIdsFromRemotes,
  type SeatPort,
} from '@/lib/three/seatPort';
import {
  createSeatRpcClient,
  createSupabaseSeatPort,
} from '@/lib/multiplayer/seatLockClient';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { getSupabaseEnv, type SupabaseEnv } from '@/lib/supabase/env';
import { AssetProbe } from '@/components/three/AssetProbe';
import { BoothSlot } from '@/components/three/BoothSlot';
import { GazeReticle } from '@/components/three/GazeReticle';
import { LayoutCArchitecture } from '@/components/three/LayoutCArchitecture';
import { RemoteAvatarsLayer } from '@/components/three/RiggedAvatar';
import {
  NonVrControls,
  type ForcedCameraTarget,
  type InspectIntent,
} from '@/components/three/NonVrControls';
import { SceneLoader } from '@/components/three/SceneLoader';
import { FootprintMarker } from '@/components/three/FootprintMarker';
import { isSeatNodeId, type SeatNodeId } from '@/lib/three/layoutCContract';
import { SceneDiagnostics } from '@/components/three/SceneDiagnostics';
import {
  SofaInteraction,
  type CameraTransitionRequest,
} from '@/components/three/SofaInteraction';
import { VrStereoRenderer } from '@/components/three/VrStereoRenderer';
import {
  VrWorldPanels,
  parseVrGazeTarget,
} from '@/components/three/VrWorldPanels';
import { WindowSkybox } from '@/components/three/WindowSkybox';
import {
  useExhibitionStore,
  type CameraPose,
} from '@/stores/exhibitionStore';
import {
  useLocomotionStore,
  useResetLocomotionOnModeChange,
} from '@/stores/locomotionStore';
import { useNoticeStore } from '@/stores/noticeStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import { selectBadBoothIds, usePreTourStore } from '@/stores/preTourStore';
import { computeExhibitionAlerts } from '@/lib/exhibition/alerts';
import {
  detectDeviceCapabilities,
  type DeviceCapabilities,
} from '@/lib/vr/deviceCheck';
import { useVrStore } from '@/stores/vrStore';
import type { BoothWithCategory, Category } from '@/types/database';
import { ChatHud2D } from './ChatHud2D';
import { ExhibitionAlerts } from './ExhibitionAlerts';
import { ExhibitionHud } from './ExhibitionHud';
import { HintToast } from './HintToast';
import { Inspect3DModal } from './Inspect3DModal';
import { InspectDevicesScreen } from './InspectDevicesScreen';
import { LobbyDirectoryBoard } from './LobbyDirectoryBoard';
import { NoticeToast } from './NoticeToast';
import { BotSwarmDriver } from './BotSwarmDriver';
import { PosterInspectModal } from './PosterInspectModal';
import { PreTourLoader } from './PreTourLoader';
import { ProximityInteractCard } from './ProximityInteractCard';
import { ReadinessPill } from './ReadinessPill';
import { VirtualJoystick } from './VirtualJoystick';
import { SeatUnloadGuard } from './SeatUnloadGuard';

export interface ExhibitionExperienceProps {
  initialBooths: BoothWithCategory[];
  categories?: Category[];
  initialNickname?: string;
  initialBoothId?: string | null;
}

/** A seat authority backed by the shared lock, with what its unload guard needs. */
interface OnlineSeat {
  port: SeatPort & { dispose(): void };
  env: SupabaseEnv;
  playerId: string;
}

const readSeatRoomId = () => useMultiplayerStore.getState().roomId;

const scratchGazePos = new THREE.Vector3();

function resolveSessionIdentity(preferredNickname?: string): {
  id: string;
  nickname: string;
  avatarPreset: string;
} {
  const existing = useMultiplayerStore.getState().localPlayer;
  const id =
    existing?.id ??
    (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `guest-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  const suffix =
    id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || '0001';
  const nickname = preferredNickname
    ? sanitizeNickname(preferredNickname, `Tamu-${suffix}`)
    : existing?.nickname
      ? sanitizeNickname(existing.nickname, `Tamu-${suffix}`)
      : `Tamu-${suffix}`;

  const presetIndex =
    id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) %
    AVATAR_PRESETS.length;
  const avatarPreset = existing?.avatarPreset
    ? resolveAvatarPreset(existing.avatarPreset).id
    : (AVATAR_PRESETS[presetIndex]?.id ?? DEFAULT_AVATAR_PRESET_ID);

  return { id, nickname, avatarPreset };
}

function resolveBoothForGaze(
  boothIdOrSlot: string,
  object: THREE.Object3D,
  booths: BoothWithCategory[]
): BoothWithCategory | null {
  const direct = booths.find((b) => b.id === boothIdOrSlot);
  if (direct) {
    return direct;
  }

  let cursor: THREE.Object3D | null = object;
  while (cursor) {
    const candidateId = cursor.userData?.boothId;
    if (typeof candidateId === 'string' && candidateId.length > 0) {
      const matched = booths.find((b) => b.id === candidateId);
      if (matched) {
        return matched;
      }
    }
    cursor = cursor.parent;
  }

  return null;
}

export function ExhibitionExperience({
  initialBooths,
  categories,
  initialNickname,
  initialBoothId = null,
}: ExhibitionExperienceProps): React.JSX.Element {
  const router = useRouter();
  const usePreTour = categories !== undefined;
  const preTourStatus = usePreTourStore((s) => s.status);
  const preTourItems = usePreTourStore((s) => s.items);
  const preTourAttempt = usePreTourStore((s) => s.attempt);
  const preTourFailed = usePreTourStore((s) => s.failed);
  const connectionStatus = useMultiplayerStore((s) => s.connectionStatus);
  const [onlineSeat, setOnlineSeat] = useState<OnlineSeat | null>(null);
  const [capabilities, setCapabilities] = useState<DeviceCapabilities | null>(
    null
  );
  const isTourReady = !usePreTour || preTourStatus === 'ready';
  const vrMode = useVrStore((s) => s.mode);
  useResetLocomotionOnModeChange(vrMode);
  const vrNickname = useVrStore((s) => s.nickname);
  const fallbackNotice = useVrStore((s) => s.fallbackNotice);
  const setFallbackNotice = useVrStore((s) => s.setFallbackNotice);
  const exitToSelect = useVrStore((s) => s.exitToSelect);

  const booths = useExhibitionStore((s) => s.booths);
  const slotMapping = useMemo(() => mapBoothsToSlots(booths), [booths]);
  useEffect(() => {
    if (slotMapping.overflowIds.length > 0) {
      console.warn(
        '[exhibition] published booths without a slot:',
        slotMapping.overflowIds
      );
    }
  }, [slotMapping]);
  const layoutRegistry = useExhibitionStore((s) => s.layoutRegistry);
  const slotAnchors = useExhibitionStore((s) => s.slotAnchors);
  const activeModal = useExhibitionStore((s) => s.activeModal);
  const setBooths = useExhibitionStore((s) => s.setBooths);
  const closeInspection = useExhibitionStore((s) => s.closeInspection);

  const [forcedCameraTarget, setForcedCameraTarget] =
    useState<ForcedCameraTarget | null>(null);
  const [isDirectoryOpen, setIsDirectoryOpen] = useState(false);
  const forcedTargetTokenRef = useRef(0);
  const appliedDeepLinkRef = useRef<string | null>(null);

  const realtimeClientRef = useRef<ExhibitionRealtimeClient | null>(null);

  const livePoseRef = useRef<CameraPose>({
    position: [
      LAYOUT_C_SPAWN.position[0],
      LAYOUT_C_SPAWN.position[1],
      LAYOUT_C_SPAWN.position[2],
    ],
    yaw: LAYOUT_C_SPAWN.yaw,
    pitch: 0,
  });

  // Reusable scratch payload for zero allocations inside useFrame pose callback
  const broadcastPayloadRef = useRef<PlayerPosePayload>({
    id: '',
    nickname: 'Tamu',
    avatarPreset: DEFAULT_AVATAR_PRESET_ID,
    x: LAYOUT_C_SPAWN.position[0],
    y: LAYOUT_C_SPAWN.position[1],
    z: LAYOUT_C_SPAWN.position[2],
    yaw: LAYOUT_C_SPAWN.yaw,
    state: 'idle',
    seatId: null,
    sentAt: 0,
  });

  useEffect(() => {
    setBooths(initialBooths);
  }, [initialBooths, setBooths]);

  // Server rendered no booths: fetch the public published list once.
  const hasInitialBooths = initialBooths.length > 0;
  useEffect(() => {
    if (hasInitialBooths) return;
    let cancelled = false;
    fetch('/api/booths', { cache: 'no-store' })
      .then((res) =>
        res.ok
          ? (res.json() as Promise<{ booths?: BoothWithCategory[] }>)
          : null
      )
      .then((body) => {
        if (!cancelled && body && Array.isArray(body.booths)) {
          setBooths(body.booths);
        }
      })
      .catch(() => {
        // Keep the empty list; the page works without booths.
      });
    return () => {
      cancelled = true;
    };
  }, [hasInitialBooths, setBooths]);

  // Close any open 2D modal/directory when switching into VR mode so no 2D state lingers
  useEffect(() => {
    if (vrMode === 'vr') {
      closeInspection();
      setIsDirectoryOpen(false);
    }
  }, [vrMode, closeInspection]);

  // Apply /exhibition?booth=<id> deep-link spawn once the visitor enters the gallery (FR-015)
  useEffect(() => {
    if (vrMode === 'select') {
      return;
    }
    const trimmedParam =
      typeof initialBoothId === 'string' ? initialBoothId.trim() : '';
    if (!trimmedParam || appliedDeepLinkRef.current === trimmedParam) {
      return;
    }
    // With the pre-tour loader the building anchors must exist first (Layout C).
    if (usePreTour && (!isTourReady || slotAnchors.length === 0)) {
      return;
    }
    appliedDeepLinkRef.current = trimmedParam;

    const resolved = resolveDeepLinkSpawnPose(
      trimmedParam,
      initialBooths,
      slotAnchors.length > 0 ? slotAnchors : undefined
    );
    if (!resolved) {
      // Not published / unknown id / no anchor: stay in the lobby spawn.
      // ExhibitionAlerts explains why to the visitor.
      return;
    }

    livePoseRef.current.position[0] = resolved.position[0];
    livePoseRef.current.position[1] = resolved.position[1];
    livePoseRef.current.position[2] = resolved.position[2];
    livePoseRef.current.yaw = resolved.yaw;
    livePoseRef.current.pitch = 0;
    useExhibitionStore.getState().updateCameraZ(resolved.position[2]);

    if (vrMode === 'vr') {
      useVrStore
        .getState()
        .requestVrTeleport(resolved.position, resolved.yaw, true);
    } else {
      forcedTargetTokenRef.current += 1;
      setForcedCameraTarget({
        position: resolved.position,
        yaw: resolved.yaw,
        instant: true,
        token: forcedTargetTokenRef.current,
      });
    }
  }, [vrMode, initialBoothId, initialBooths, slotAnchors, usePreTour, isTourReady]);

  useEffect(() => {
    setCapabilities(detectDeviceCapabilities());
  }, []);

  const alerts = useMemo(
    () =>
      computeExhibitionAlerts({
        initialBoothId,
        booths: initialBooths,
        anchoredSlots: slotAnchors.map((a) => a.slotIndex),
        failedBoothIds: selectBadBoothIds({
          items: preTourItems,
          failed: preTourFailed,
        }),
      }),
    [initialBoothId, initialBooths, slotAnchors, preTourItems, preTourFailed]
  );

  // Connect to Supabase Realtime once the visitor leaves the Inspect Devices screen and assets are ready
  const isInGallery = vrMode !== 'select';

  // Drive pre-tour loading manifest when entering the gallery
  useEffect(() => {
    if (!usePreTour) return;
    if (!isInGallery) {
      usePreTourStore.getState().reset();
      return;
    }

    const baseManifest = buildPreTourManifest([], [], LAYOUT_C_SPAWN.position);
    usePreTourStore.getState().begin(baseManifest);
    if (Array.isArray(initialBooths) && categories && categories.length > 0) {
      usePreTourStore.getState().markDone('metadata');
    } else {
      usePreTourStore.getState().markFailed('metadata', 'empty_categories');
    }
  }, [usePreTour, isInGallery, initialBooths, categories]);

  // Append initial-area work items once Layout C slot anchors are extracted
  useEffect(() => {
    if (!usePreTour || !isInGallery || slotAnchors.length === 0) return;
    const workItems = buildWorkPreTourItems(
      booths,
      slotAnchors,
      livePoseRef.current.position
    );
    if (workItems.length > 0) {
      usePreTourStore.getState().appendItems(workItems);
    }
  }, [usePreTour, isInGallery, booths, slotAnchors]);

  useEffect(() => {
    if (!isInGallery) {
      setForcedCameraTarget(null);
      livePoseRef.current.position[0] = LAYOUT_C_SPAWN.position[0];
      livePoseRef.current.position[1] = LAYOUT_C_SPAWN.position[1];
      livePoseRef.current.position[2] = LAYOUT_C_SPAWN.position[2];
      livePoseRef.current.yaw = LAYOUT_C_SPAWN.yaw;
      livePoseRef.current.pitch = 0;
      useMultiplayerStore.getState().setLocalState('idle', null);
      return;
    }

    if (!isTourReady) {
      return;
    }

    const identity = resolveSessionIdentity(vrNickname || initialNickname);
    broadcastPayloadRef.current.id = identity.id;
    broadcastPayloadRef.current.nickname = identity.nickname;
    broadcastPayloadRef.current.avatarPreset = identity.avatarPreset;

    const client = new ExhibitionRealtimeClient();
    realtimeClientRef.current = client;

    let connected = false;
    try {
      client.connect(`${ROOM_PREFIX}1`, {
        id: identity.id,
        nickname: identity.nickname,
        avatarPreset: identity.avatarPreset,
        x: livePoseRef.current.position[0],
        y: livePoseRef.current.position[1],
        z: livePoseRef.current.position[2],
        yaw: livePoseRef.current.yaw,
        state: 'idle',
        seatId: null,
      });
      connected = true;
    } catch {
      // Fallback gracefully to offline local presence if Supabase env is absent
      useMultiplayerStore.getState().setLocalPlayer({
        id: identity.id,
        nickname: identity.nickname,
        avatarPreset: identity.avatarPreset,
        state: 'idle',
        seatId: null,
      });
      useMultiplayerStore.getState().setConnectionStatus('disconnected');
    }

    // Seat locks use the shared lock when Supabase is configured. Otherwise the local port stays.
    let online: OnlineSeat | null = null;
    if (connected) {
      try {
        online = {
          env: getSupabaseEnv(),
          playerId: identity.id,
          port: createSupabaseSeatPort({
            rpc: createSeatRpcClient(createBrowserSupabaseClient()),
            getRoomId: readSeatRoomId,
            playerId: identity.id,
            isOccupiedByOther: (seatId) =>
              occupiedSeatIdsFromRemotes(
                useMultiplayerStore.getState().remotePlayers
              ).has(seatId),
            onPresenceSeat: (seatId) =>
              client.updatePresenceState(seatId ? 'sitting' : 'idle', seatId),
            onLockLost: () => {
              useLocomotionStore.getState().dispatch({ type: 'STAND_UP' });
              useNoticeStore
                .getState()
                .showNotice('Koneksi kursi terputus, Anda berdiri kembali');
            },
          }),
        };
      } catch {
        online = null;
      }
    }
    setOnlineSeat(online);

    return () => {
      // Release while the realtime client is still connected, so 'idle' is published.
      const locomotion = useLocomotionStore.getState();
      if (locomotion.mode === 'SITTING' || locomotion.mode === 'SEAT_PENDING') {
        if (online && locomotion.seatId) {
          online.port.release(locomotion.seatId);
        }
        useLocomotionStore.getState().reset();
      }
      online?.port.dispose();
      setOnlineSeat(null);
      client.disconnect();
      if (realtimeClientRef.current === client) {
        realtimeClientRef.current = null;
      }
    };
  }, [isInGallery, isTourReady, vrNickname, initialNickname]);

  const handlePoseChange = useCallback((pose: CameraPose) => {
    livePoseRef.current.position[0] = pose.position[0];
    livePoseRef.current.position[1] = pose.position[1];
    livePoseRef.current.position[2] = pose.position[2];
    livePoseRef.current.yaw = pose.yaw;
    livePoseRef.current.pitch = pose.pitch;

    const client = realtimeClientRef.current;
    const localPlayer = useMultiplayerStore.getState().localPlayer;
    if (!client || !localPlayer) {
      return;
    }

    const scratch = broadcastPayloadRef.current;
    scratch.id = localPlayer.id;
    scratch.nickname = localPlayer.nickname;
    scratch.avatarPreset = localPlayer.avatarPreset;
    scratch.x = pose.position[0];
    // Remote clients snap avatars to the floor; the outgoing height is always 0.
    scratch.y = 0;
    scratch.z = pose.position[2];
    scratch.yaw = pose.yaw;
    scratch.state = localPlayer.state;
    scratch.seatId = localPlayer.seatId;
    scratch.sentAt = Date.now();

    client.broadcastPose(scratch);
  }, []);

  const handleMovementStateChange = useCallback((isMoving: boolean) => {
    const localPlayer = useMultiplayerStore.getState().localPlayer;
    if (!localPlayer || localPlayer.state === 'sitting') {
      return;
    }
    const nextState = isMoving ? 'walking' : 'idle';
    if (localPlayer.state === nextState) {
      return;
    }
    const client = realtimeClientRef.current;
    if (client) {
      client.updatePresenceState(nextState, null);
    } else {
      useMultiplayerStore.getState().setLocalState(nextState, null);
    }
  }, []);

  // Presence for seat changes: realtime when connected, otherwise the local store.
  const publishLocalPresence = useCallback(
    (state: AvatarState, seatId: SeatNodeId | null) => {
      const client = realtimeClientRef.current;
      if (client) {
        client.updatePresenceState(state, seatId);
      } else {
        useMultiplayerStore.getState().setLocalState(state, seatId);
      }
    },
    []
  );

  const localSeatPort = useMemo(
    () => createLocalSeatPort(publishLocalPresence),
    [publishLocalPresence]
  );
  const seatPort: SeatPort = onlineSeat ? onlineSeat.port : localSeatPort;

  const handleSeatCameraTransition = useCallback(
    (req: CameraTransitionRequest) => {
      // VR cameras move by teleport; the non-VR forced target is never read there.
      if (useVrStore.getState().mode === 'vr') {
        useVrStore.getState().requestVrTeleport(req.position, req.yaw);
        return;
      }
      forcedTargetTokenRef.current += 1;
      setForcedCameraTarget({
        position: req.position,
        yaw: req.yaw,
        durationS: req.durationS,
        token: forcedTargetTokenRef.current,
      });
    },
    []
  );

  // Stand up from a locomotion seat (the seat flow releases it and steps out),
  // or from a VR-only seat, where only presence needs to change.
  const requestStandUp = useCallback(() => {
    if (useLocomotionStore.getState().mode === 'SITTING') {
      useLocomotionStore.getState().dispatch({ type: 'STAND_UP' });
      return;
    }
    if (useMultiplayerStore.getState().localPlayer?.state === 'sitting') {
      publishLocalPresence('idle', null);
    }
  }, [publishLocalPresence]);

  // The camera move to the standing pose comes from SofaInteraction's stand-up
  // transition (in front of the seat), so this only steps out and closes panels.
  const handleVrStandUp = useCallback(() => {
    requestStandUp();
    useVrStore.getState().closeVrPanels();
  }, [requestStandUp]);

  const handleSendChat = useCallback((rawText: string): boolean => {
    const client = realtimeClientRef.current;
    if (client) {
      return client.sendChat(rawText);
    }
    const localPlayer = useMultiplayerStore.getState().localPlayer;
    if (!localPlayer) {
      return false;
    }
    const now = Date.now();
    return useMultiplayerStore.getState().receiveChatMessage(
      {
        id: `${localPlayer.id}-${now}`,
        senderId: localPlayer.id,
        senderName: localPlayer.nickname,
        text: rawText,
        sentAt: now,
      },
      now
    );
  }, []);

  const handleVrQuickChat = useCallback(
    (msg: string) => {
      handleSendChat(msg);
      useVrStore.getState().setVrQuickChatOpen(false);
    },
    [handleSendChat]
  );

  const snapshotPose = useCallback((): CameraPose => {
    const p = livePoseRef.current;
    return {
      position: [p.position[0], p.position[1], p.position[2]],
      yaw: p.yaw,
      pitch: p.pitch,
    };
  }, []);

  const handleVrGazeTrigger = useCallback(
    (targetId: string, object: THREE.Object3D) => {
      const action = parseVrGazeTarget(targetId);
      if (!action) {
        return;
      }

      const vrStore = useVrStore.getState();

      switch (action.type) {
        case 'waypoint': {
          object.getWorldPosition(scratchGazePos);
          requestStandUp();
          vrStore.closeVrPanels();
          vrStore.requestVrTeleport([
            scratchGazePos.x,
            STANDING_EYE_HEIGHT,
            scratchGazePos.z,
          ]);
          return;
        }
        case 'seat': {
          // Only a contract seat can be sat in; any other gaze target is ignored.
          if (!isSeatNodeId(action.id)) {
            return;
          }
          // Same seat flow as non-VR: the seat port grants or denies, and sitting
          // (presence and camera) happens only on a GRANTED outcome.
          vrStore.closeVrPanels();
          useLocomotionStore.getState().requestSeatIntent(action.id);
          return;
        }
        case 'stand': {
          handleVrStandUp();
          return;
        }
        case 'hero': {
          routeInspectIntent(
            { kind: 'hero' },
            snapshotPose(),
            useExhibitionStore.getState()
          );
          return;
        }
        case 'poster': {
          const matched = resolveBoothForGaze(
            action.boothId,
            object,
            useExhibitionStore.getState().booths
          );
          if (matched) {
            vrStore.openVrPoster(matched.id);
          }
          return;
        }
        case 'model': {
          const matched = resolveBoothForGaze(
            action.boothId,
            object,
            useExhibitionStore.getState().booths
          );
          if (matched) {
            vrStore.openVrInspect(
              matched.id,
              matched.default_rpm,
              matched.max_rpm
            );
          }
          return;
        }
        case 'rpm_delta': {
          vrStore.adjustVrRpm(action.delta);
          return;
        }
        case 'rpm_toggle': {
          vrStore.toggleVrPlaying();
          return;
        }
        case 'quick_chat_toggle': {
          vrStore.toggleVrQuickChat();
          return;
        }
        case 'quick_chat': {
          handleVrQuickChat(action.message);
          return;
        }
        case 'close_panel': {
          vrStore.closeVrPanels();
          return;
        }
        case 'exit_vr': {
          vrStore.exitToSelect();
          return;
        }
      }
    },
    [requestStandUp, handleVrQuickChat, handleVrStandUp, snapshotPose]
  );

  const handleTeleportToBooth = useCallback(
    (booth: BoothWithCategory) => {
      if (
        typeof booth.slot_index !== 'number' ||
        !Number.isInteger(booth.slot_index) ||
        booth.slot_index < 0
      ) {
        return;
      }

      requestStandUp();

      const anchor = useExhibitionStore
        .getState()
        .slotAnchors.find((a) => a.slotIndex === booth.slot_index);
      const pose = anchor
        ? computeFrontOfSlotPose(anchor)
        : computeFrontOfBoothPose(booth.slot_index);
      livePoseRef.current.position[0] = pose.position[0];
      livePoseRef.current.position[1] = pose.position[1];
      livePoseRef.current.position[2] = pose.position[2];
      livePoseRef.current.yaw = pose.yaw;
      livePoseRef.current.pitch = 0;
      useExhibitionStore.getState().updateCameraZ(pose.position[2]);

      forcedTargetTokenRef.current += 1;
      setForcedCameraTarget({
        position: pose.position,
        yaw: pose.yaw,
        instant: true,
        token: forcedTargetTokenRef.current,
      });
      setIsDirectoryOpen(false);
    },
    [requestStandUp]
  );

  // NonVrControls is disabled in VR and while a modal is open, so only 2D taps reach this.
  const anchorBySlot = useMemo(() => {
    const map = new Map<number, (typeof slotAnchors)[number]>();
    for (const anchor of slotAnchors) {
      map.set(anchor.slotIndex, anchor);
    }
    return map;
  }, [slotAnchors]);

  const [boothZones, setBoothZones] = useState<Record<string, DistanceLoadZone>>({});
  const [proximityTarget, setProximityTarget] = useState<ProximityTarget>(null);
  const [heroCardDismissed, setHeroCardDismissed] = useState(false);

  const heroWorldPos = useMemo((): readonly [number, number, number] => {
    const heroSlot = layoutRegistry?.hero.slot;
    if (!heroSlot) return HERO_WORLD_POSITION;
    const p = new THREE.Vector3();
    heroSlot.getWorldPosition(p);
    return [p.x, p.y, p.z];
  }, [layoutRegistry]);

  // Details open only when the visitor stands near the work; far taps get a hint.
  const handleInspectIntent = useCallback(
    (intent: InspectIntent) => {
      const pose = snapshotPose();
      if (
        !isInspectIntentInRange(
          intent,
          pose.position,
          slotMapping.slots,
          anchorBySlot,
          heroWorldPos
        )
      ) {
        useNoticeStore.getState().showNotice(TOO_FAR_NOTICE);
        return;
      }
      routeInspectIntent(intent, pose, useExhibitionStore.getState());
    },
    [snapshotPose, slotMapping, anchorBySlot, heroWorldPos]
  );

  useEffect(() => {
    if (!isInGallery || !isTourReady || vrMode === 'vr') {
      setProximityTarget(null);
      return;
    }

    const evaluateProximity = () => {
      const next = findFacingProximityTarget(
        livePoseRef.current,
        slotMapping.slots,
        anchorBySlot,
        heroWorldPos
      );
      setProximityTarget((prev) => {
        const prevKey =
          prev === null ? 'none' : prev.kind === 'hero' ? 'hero' : `booth:${prev.booth.id}`;
        const nextKey =
          next === null ? 'none' : next.kind === 'hero' ? 'hero' : `booth:${next.booth.id}`;
        if (prevKey === nextKey) return prev;
        return next;
      });
      if (next?.kind !== 'hero') {
        setHeroCardDismissed(false);
      }
    };

    evaluateProximity();
    const intervalId = setInterval(evaluateProximity, 200);
    return () => clearInterval(intervalId);
  }, [isInGallery, isTourReady, vrMode, slotMapping, anchorBySlot, heroWorldPos]);

  const handleOpenProximityPoster = useCallback(
    (boothId: string) => {
      useExhibitionStore.getState().openPoster(boothId, snapshotPose());
    },
    [snapshotPose]
  );

  const handleOpenProximity3D = useCallback(
    (boothId: string) => {
      useExhibitionStore.getState().openInspect3D(boothId, snapshotPose());
    },
    [snapshotPose]
  );

  const handleOpenProximityHero = useCallback(() => {
    useExhibitionStore.getState().openHeroInspect(snapshotPose());
  }, [snapshotPose]);

  useEffect(() => {
    if (!isInGallery) return;

    const evaluateZones = () => {
      const camPos = livePoseRef.current.position;
      setBoothZones((prev) => {
        let changed = false;
        const next: Record<string, DistanceLoadZone> = {};
        for (let slotIndex = 0; slotIndex < slotMapping.slots.length; slotIndex += 1) {
          const booth = slotMapping.slots[slotIndex];
          if (!booth) continue;
          const anchor = anchorBySlot.get(slotIndex);
          const zone: DistanceLoadZone = anchor
            ? getBoothLoadZoneByDistance(distanceXZ(camPos, anchor.position))
            : 'unloaded';
          next[booth.id] = zone;
          if (prev[booth.id] !== zone) {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    };

    evaluateZones();
    const intervalId = setInterval(evaluateZones, 250);
    return () => clearInterval(intervalId);
  }, [isInGallery, slotMapping, anchorBySlot]);

  const handlePreTourRetry = useCallback(() => {
    usePreTourStore.getState().retry();
    if (Array.isArray(initialBooths) && categories && categories.length > 0) {
      usePreTourStore.getState().markDone('metadata');
    }
    router.refresh();
  }, [initialBooths, categories, router]);

  const handlePreTourBack = useCallback(() => {
    usePreTourStore.getState().reset();
    router.push('/');
  }, [router]);

  if (vrMode === 'select') {
    return <InspectDevicesScreen initialNickname={initialNickname} />;
  }

  const isVrMode = vrMode === 'vr';

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-canvas text-ink">
      <SceneLoader className="h-full w-full">
        <WindowSkybox />
        <SceneDiagnostics />
        {usePreTour &&
          preTourItems.map((item) => (
            <AssetProbe key={`${preTourAttempt}:${item.id}`} item={item} />
          ))}
        <Suspense fallback={null}>
          <LayoutCArchitecture />
        </Suspense>
        {slotMapping.slots.map((booth, slotIndex) => {
          const anchor = anchorBySlot.get(slotIndex);
          if (!booth || !anchor) return null;
          return (
            <BoothSlot
              key={booth.id}
              booth={booth}
              slotIndex={slotIndex}
              anchor={anchor}
              posterMesh={layoutRegistry?.slotPosters[slotIndex] ?? null}
              zone={boothZones[booth.id] ?? 'unloaded'}
            />
          );
        })}
        <RemoteAvatarsLayer />
        <FootprintMarker />
        {onlineSeat && (
          <SeatUnloadGuard
            env={onlineSeat.env}
            getRoomId={readSeatRoomId}
            playerId={onlineSeat.playerId}
          />
        )}
        <SofaInteraction
          seatPort={seatPort}
          onCameraTransition={handleSeatCameraTransition}
          approachMode={isVrMode ? 'teleport' : 'walk'}
        />
        <NonVrControls
          enabled={isTourReady && !isVrMode && activeModal === 'none'}
          initialYaw={LAYOUT_C_SPAWN.yaw}
          forcedTarget={forcedCameraTarget}
          onPoseChange={handlePoseChange}
          onMovementStateChange={handleMovementStateChange}
          onInspectIntent={handleInspectIntent}
        />
        <VrStereoRenderer active={isTourReady && isVrMode} onPoseChange={handlePoseChange} />
        <GazeReticle active={isTourReady && isVrMode} onTriggerTarget={handleVrGazeTrigger} />
        <VrWorldPanels
          onSendQuickChat={handleVrQuickChat}
          onStandUp={handleVrStandUp}
        />
      </SceneLoader>

      {usePreTour && (
        <PreTourLoader
          onRetry={handlePreTourRetry}
          onBack={handlePreTourBack}
        />
      )}

      {/* Non-VR 2D Overlays — STRICTLY suppressed when vrMode === 'vr' so nothing leaks over StereoEffect */}
      {isTourReady && !isVrMode && (
        <>
          <ExhibitionHud
            worksCount={booths.length}
            onToggleDirectory={() => setIsDirectoryOpen((prev) => !prev)}
            isDirectoryOpen={isDirectoryOpen}
            onChangeMode={exitToSelect}
            readiness={
              <ReadinessPill
                webgl2={capabilities ? capabilities.webgl2 : null}
                gyro={capabilities ? capabilities.hasDeviceOrientation : null}
                connection={connectionStatus}
                assets={
                  preTourStatus === 'error'
                    ? 'error'
                    : isTourReady
                      ? 'ready'
                      : 'loading'
                }
              />
            }
          />

          <ExhibitionAlerts
            deepLinkMissing={alerts.deepLinkMissing}
            badBoothCount={alerts.badBoothCount}
          />

          {activeModal === 'none' && (
            <HintToast message="Klik lantai untuk berjalan • Klik sofa untuk duduk • Seret untuk menoleh • Klik poster/3D untuk inspeksi" />
          )}

          {fallbackNotice && (
            <div
              role="status"
              className="fixed left-1/2 top-20 z-30 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-warning bg-warning/20 px-4 py-2 text-xs font-medium text-ink shadow-lg backdrop-blur-md"
            >
              <span>{fallbackNotice}</span>
              <button
                type="button"
                onClick={() => setFallbackNotice(null)}
                className="rounded border border-ink/20 bg-surface px-2 py-0.5 text-[11px] font-semibold text-ink hover:border-ink"
              >
                Tutup
              </button>
            </div>
          )}

          {activeModal === 'none' && isDirectoryOpen && (
            <div className="pointer-events-none fixed right-4 top-20 z-30 w-[calc(100vw-2rem)] max-w-sm">
              <LobbyDirectoryBoard
                booths={booths}
                categories={categories}
                onTeleportToBooth={handleTeleportToBooth}
                onClose={() => setIsDirectoryOpen(false)}
              />
            </div>
          )}

          {isTourReady && !isVrMode && activeModal === 'none' && (
            <VirtualJoystick />
          )}

          {activeModal === 'none' && !isDirectoryOpen && (
            <ProximityInteractCard
              target={proximityTarget}
              heroDismissed={heroCardDismissed}
              onDismissHero={() => setHeroCardDismissed(true)}
              onInspectPoster={handleOpenProximityPoster}
              onInspect3D={handleOpenProximity3D}
              onInspectHero={handleOpenProximityHero}
            />
          )}

          {activeModal === 'none' && (
            <ChatHud2D
              onSendChat={handleSendChat}
              onStandUp={requestStandUp}
            />
          )}

          <NoticeToast />

          <PosterInspectModal />
          <Inspect3DModal />
        </>
      )}
      <BotSwarmDriver />
    </main>
  );
}

'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { STANDING_EYE_HEIGHT } from '@/lib/constants/exhibition';
import {
  ROOM_PREFIX,
  sanitizeNickname,
  type PlayerPosePayload,
} from '@/lib/multiplayer/protocol';
import { ExhibitionRealtimeClient } from '@/lib/multiplayer/realtimeClient';
import { computeStandPose } from '@/lib/three/sofa';
import { BoothSlot } from '@/components/three/BoothSlot';
import { GreyboxArchitecture } from '@/components/three/GreyboxArchitecture';
import {
  AVATAR_PRESET_COLORS,
  RemoteAvatarsLayer,
} from '@/components/three/LowPolyAvatar';
import {
  NonVrControls,
  type ForcedCameraTarget,
} from '@/components/three/NonVrControls';
import { SceneLoader } from '@/components/three/SceneLoader';
import { SofaInteraction } from '@/components/three/SofaInteraction';
import {
  useExhibitionStore,
  type CameraPose,
} from '@/stores/exhibitionStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';
import type { Booth } from '@/types/database';
import { ChatHud2D } from './ChatHud2D';
import { Inspect3DModal } from './Inspect3DModal';
import { PosterInspectModal } from './PosterInspectModal';

export interface ExhibitionExperienceProps {
  initialBooths: Booth[];
  initialNickname?: string;
}

const AVATAR_PRESET_KEYS = Object.keys(AVATAR_PRESET_COLORS);

function createSessionIdentity(initialNickname?: string): {
  id: string;
  nickname: string;
  avatarPreset: string;
} {
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `guest-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const suffix = id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || '0001';
  const nickname = initialNickname
    ? sanitizeNickname(initialNickname, `Tamu-${suffix}`)
    : `Tamu-${suffix}`;

  const presetIndex =
    id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) %
    AVATAR_PRESET_KEYS.length;
  const avatarPreset = AVATAR_PRESET_KEYS[presetIndex] ?? 'cyan';

  return { id, nickname, avatarPreset };
}

export function ExhibitionExperience({
  initialBooths,
  initialNickname,
}: ExhibitionExperienceProps): React.JSX.Element {
  const booths = useExhibitionStore((s) => s.booths);
  const segmentCount = useExhibitionStore((s) => s.segmentCount);
  const cameraSegment = useExhibitionStore((s) => s.cameraSegment);
  const activeModal = useExhibitionStore((s) => s.activeModal);
  const setBooths = useExhibitionStore((s) => s.setBooths);
  const openPoster = useExhibitionStore((s) => s.openPoster);
  const openInspect3D = useExhibitionStore((s) => s.openInspect3D);

  const [forcedCameraTarget, setForcedCameraTarget] =
    useState<ForcedCameraTarget | null>(null);
  const forcedTargetTokenRef = useRef(0);
  const seatedYawRef = useRef(0);

  const realtimeClientRef = useRef<ExhibitionRealtimeClient | null>(null);

  const livePoseRef = useRef<CameraPose>({
    position: [0, STANDING_EYE_HEIGHT, 4],
    yaw: 0,
    pitch: 0,
  });

  // Reusable scratch payload for zero allocations inside useFrame pose callback
  const broadcastPayloadRef = useRef<PlayerPosePayload>({
    id: '',
    nickname: 'Tamu',
    avatarPreset: 'cyan',
    x: 0,
    y: STANDING_EYE_HEIGHT,
    z: 4,
    yaw: 0,
    state: 'idle',
    seatId: null,
    sentAt: 0,
  });

  useEffect(() => {
    setBooths(initialBooths);
  }, [initialBooths, setBooths]);

  useEffect(() => {
    const identity = createSessionIdentity(initialNickname);
    broadcastPayloadRef.current.id = identity.id;
    broadcastPayloadRef.current.nickname = identity.nickname;
    broadcastPayloadRef.current.avatarPreset = identity.avatarPreset;

    const client = new ExhibitionRealtimeClient();
    realtimeClientRef.current = client;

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

    return () => {
      client.disconnect();
      if (realtimeClientRef.current === client) {
        realtimeClientRef.current = null;
      }
    };
  }, [initialNickname]);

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
    scratch.y = pose.position[1];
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

  const handleSit = useCallback(
    (
      seatId: string,
      pose: { position: [number, number, number]; yaw: number }
    ) => {
      seatedYawRef.current = pose.yaw;
      const client = realtimeClientRef.current;
      if (client) {
        client.updatePresenceState('sitting', seatId);
      } else {
        useMultiplayerStore.getState().setLocalState('sitting', seatId);
      }
      forcedTargetTokenRef.current += 1;
      setForcedCameraTarget({
        position: pose.position,
        yaw: pose.yaw,
        token: forcedTargetTokenRef.current,
      });
    },
    []
  );

  const handleStandFromFloor = useCallback(() => {
    const client = realtimeClientRef.current;
    if (client) {
      client.updatePresenceState('idle', null);
    } else {
      useMultiplayerStore.getState().setLocalState('idle', null);
    }
  }, []);

  const handleStandUpButton = useCallback(() => {
    const currentPos = livePoseRef.current.position;
    const currentSegments = useExhibitionStore.getState().segmentCount;
    const standPose = computeStandPose(
      currentPos,
      seatedYawRef.current,
      currentSegments
    );

    const client = realtimeClientRef.current;
    if (client) {
      client.updatePresenceState('idle', null);
    } else {
      useMultiplayerStore.getState().setLocalState('idle', null);
    }

    forcedTargetTokenRef.current += 1;
    setForcedCameraTarget({
      position: standPose.position,
      token: forcedTargetTokenRef.current,
    });
  }, []);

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

  const snapshotPose = useCallback((): CameraPose => {
    const p = livePoseRef.current;
    return {
      position: [p.position[0], p.position[1], p.position[2]],
      yaw: p.yaw,
      pitch: p.pitch,
    };
  }, []);

  const handleSelectPoster = useCallback(
    (boothId: string) => {
      openPoster(boothId, snapshotPose());
    },
    [openPoster, snapshotPose]
  );

  const handleSelectModel = useCallback(
    (boothId: string) => {
      openInspect3D(boothId, snapshotPose());
    },
    [openInspect3D, snapshotPose]
  );

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-slate-950 text-slate-100">
      <SceneLoader className="h-full w-full">
        <GreyboxArchitecture
          segmentCount={segmentCount}
          approvedCount={booths.length}
        />
        {booths.map((booth) => (
          <BoothSlot
            key={booth.id}
            booth={booth}
            cameraSegment={cameraSegment}
            onSelectPoster={handleSelectPoster}
            onSelectModel={handleSelectModel}
          />
        ))}
        <RemoteAvatarsLayer
          cameraSegment={cameraSegment}
          segmentCount={segmentCount}
        />
        <SofaInteraction
          enabled={activeModal === 'none'}
          onSit={handleSit}
          onStand={handleStandFromFloor}
        />
        <NonVrControls
          enabled={activeModal === 'none'}
          forcedTarget={forcedCameraTarget}
          onPoseChange={handlePoseChange}
          onMovementStateChange={handleMovementStateChange}
        />
      </SceneLoader>

      {/* Non-VR HUD Top Bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-4 p-4">
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/80 px-4 py-2 backdrop-blur-md">
          <Link
            href="/"
            className="text-sm font-bold tracking-tight text-white hover:text-cyan-300"
          >
            3D Exhibition
          </Link>
          <span className="h-4 w-px bg-slate-700" />
          <span className="text-xs text-slate-300">
            Segmen {cameraSegment + 1}/{segmentCount} • {booths.length} Karya
          </span>
        </div>

        <nav className="pointer-events-auto flex items-center gap-2">
          <Link
            href="/dashboard/upload"
            className="rounded-lg border border-slate-700 bg-slate-900/85 px-3 py-1.5 text-xs font-medium text-slate-200 backdrop-blur-md transition hover:border-cyan-500/50 hover:text-cyan-300"
          >
            Upload Karya
          </Link>
          <Link
            href="/admin/curation"
            className="rounded-lg border border-slate-700 bg-slate-900/85 px-3 py-1.5 text-xs font-medium text-slate-200 backdrop-blur-md transition hover:border-cyan-500/50 hover:text-cyan-300"
          >
            Kurasi Admin
          </Link>
        </nav>
      </header>

      {/* Non-VR Multiplayer Chat Log & Stand-Up HUD */}
      {activeModal === 'none' && (
        <ChatHud2D
          onSendChat={handleSendChat}
          onStandUp={handleStandUpButton}
        />
      )}

      {/* Bottom Controls Hint */}
      {activeModal === 'none' && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-20 -translate-x-1/2 rounded-full border border-slate-800 bg-slate-950/80 px-4 py-1.5 text-xs text-slate-300 backdrop-blur-md">
          Klik lantai / lingkaran biru untuk berjalan • Klik sofa untuk duduk • Seret untuk menoleh • Klik poster/3D untuk inspeksi
        </div>
      )}

      <PosterInspectModal />
      <Inspect3DModal />
    </main>
  );
}

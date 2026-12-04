'use client';

import React, { useCallback, useEffect, useRef } from 'react';
import Link from 'next/link';
import { STANDING_EYE_HEIGHT } from '@/lib/constants/exhibition';
import { BoothSlot } from '@/components/three/BoothSlot';
import { GreyboxArchitecture } from '@/components/three/GreyboxArchitecture';
import { NonVrControls } from '@/components/three/NonVrControls';
import { SceneLoader } from '@/components/three/SceneLoader';
import {
  useExhibitionStore,
  type CameraPose,
} from '@/stores/exhibitionStore';
import type { Booth } from '@/types/database';
import { Inspect3DModal } from './Inspect3DModal';
import { PosterInspectModal } from './PosterInspectModal';

export interface ExhibitionExperienceProps {
  initialBooths: Booth[];
}

export function ExhibitionExperience({
  initialBooths,
}: ExhibitionExperienceProps): React.JSX.Element {
  const booths = useExhibitionStore((s) => s.booths);
  const segmentCount = useExhibitionStore((s) => s.segmentCount);
  const cameraSegment = useExhibitionStore((s) => s.cameraSegment);
  const activeModal = useExhibitionStore((s) => s.activeModal);
  const setBooths = useExhibitionStore((s) => s.setBooths);
  const openPoster = useExhibitionStore((s) => s.openPoster);
  const openInspect3D = useExhibitionStore((s) => s.openInspect3D);

  const livePoseRef = useRef<CameraPose>({
    position: [0, STANDING_EYE_HEIGHT, 4],
    yaw: 0,
    pitch: 0,
  });

  useEffect(() => {
    setBooths(initialBooths);
  }, [initialBooths, setBooths]);

  const handlePoseChange = useCallback((pose: CameraPose) => {
    livePoseRef.current.position[0] = pose.position[0];
    livePoseRef.current.position[1] = pose.position[1];
    livePoseRef.current.position[2] = pose.position[2];
    livePoseRef.current.yaw = pose.yaw;
    livePoseRef.current.pitch = pose.pitch;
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
        <NonVrControls
          enabled={activeModal === 'none'}
          onPoseChange={handlePoseChange}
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

      {/* Bottom Controls Hint */}
      {activeModal === 'none' && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-20 -translate-x-1/2 rounded-full border border-slate-800 bg-slate-950/80 px-4 py-1.5 text-xs text-slate-300 backdrop-blur-md">
          Klik lantai / lingkaran biru untuk berjalan • Seret untuk menoleh • Klik poster atau objek 3D untuk inspeksi
        </div>
      )}

      <PosterInspectModal />
      <Inspect3DModal />
    </main>
  );
}

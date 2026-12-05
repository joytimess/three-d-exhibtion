'use client';

import React, { useEffect } from 'react';
import dynamic from 'next/dynamic';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatSlotLabel } from '@/lib/dashboard/workspace';
import {
  HERO_EXHIBIT_ID,
  JOSEPH_PLATEAU_PROFILE,
  resolveInspectableBooth,
} from '@/lib/exhibition/heroExhibit';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import { CategoryBadge } from './CategoryBadge';

const DynamicInspect3DCanvas = dynamic(
  () => import('@/components/three/Inspect3DCanvas'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full min-h-[320px] w-full items-center justify-center bg-muted text-sm text-ink-soft">
        Memuat objek 3D...
      </div>
    ),
  }
);

export function Inspect3DModal(): React.JSX.Element | null {
  const activeModal = useExhibitionStore((s) => s.activeModal);
  const selectedBoothId = useExhibitionStore((s) => s.selectedBoothId);
  const booths = useExhibitionStore((s) => s.booths);
  const inspectRpm = useExhibitionStore((s) => s.inspectRpm);
  const isPlaying = useExhibitionStore((s) => s.isPlaying);
  const cameraReturnPose = useExhibitionStore((s) => s.cameraReturnPose);
  const setInspectRpm = useExhibitionStore((s) => s.setInspectRpm);
  const togglePlaying = useExhibitionStore((s) => s.togglePlaying);
  const openPoster = useExhibitionStore((s) => s.openPoster);
  const closeInspection = useExhibitionStore((s) => s.closeInspection);

  const booth =
    activeModal === 'inspect3d'
      ? resolveInspectableBooth(selectedBoothId, booths)
      : null;

  useEffect(() => {
    if (!booth) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeInspection();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [booth, closeInspection]);

  if (!booth) {
    return null;
  }

  const isHero = booth.id === HERO_EXHIBIT_ID;
  const supportsRotation = booth.interaction_type !== 'static';
  const hasPoster = !isHero && Boolean(booth.poster_url);

  const handleSwitchToPoster = () => {
    const pose = cameraReturnPose ?? {
      position: [0, 1.6, 0] as [number, number, number],
      yaw: 0,
      pitch: 0,
    };
    openPoster(booth.id, pose);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Inspeksi 3D ${booth.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-3 backdrop-blur-sm sm:p-5"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          closeInspection();
        }
      }}
    >
      <div className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-line bg-surface text-ink shadow-2xl">
        {/* Editorial header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-canvas px-5 py-4 sm:px-6">
          <div className="min-w-0 space-y-1">
            <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              {isHero
                ? 'Tokoh Perintis Animasi · Hall Utama'
                : `${formatSlotLabel(booth.slot_index)} · Inspeksi Karya 3D`}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-ink sm:text-3xl">
                {booth.title}
              </h2>
              {isHero ? (
                <Badge tone="accent">
                  {JOSEPH_PLATEAU_PROFILE.landmarkInvention} ({JOSEPH_PLATEAU_PROFILE.inventionYear})
                </Badge>
              ) : (
                <CategoryBadge category={booth.category} />
              )}
            </div>
            <p className="text-xs text-ink-soft">
              Seret untuk memutar 360° • Scroll / pinch untuk zoom
            </p>
          </div>

          <div className="flex items-center gap-2">
            {hasPoster && (
              <Button variant="secondary" size="sm" onClick={handleSwitchToPoster}>
                Lihat Poster
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={closeInspection}>
              Tutup
            </Button>
          </div>
        </header>

        {/* Split body: 3D studio stage + editorial curatorial sidebar */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
          <div className="relative min-h-[260px] flex-1 bg-muted">
            <DynamicInspect3DCanvas
              modelUrl={booth.model_url}
              title={booth.title}
              interactionType={booth.interaction_type}
              spinAxis={booth.spin_axis}
              rpm={inspectRpm}
              defaultRpm={booth.default_rpm}
              isPlaying={isPlaying}
            />

            <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-full border border-line bg-surface/90 px-3 py-1 font-mono text-[11px] font-bold text-ink shadow-sm backdrop-blur-sm">
              <span
                className={`h-2 w-2 rounded-full ${
                  supportsRotation && isPlaying && inspectRpm > 0
                    ? 'bg-accent ring-1 ring-ink/30'
                    : 'bg-ink-soft/40'
                }`}
                aria-hidden="true"
              />
              <span>
                {supportsRotation && isPlaying && inspectRpm > 0
                  ? `Berputar · ${inspectRpm} RPM`
                  : 'Pratinjau 360°'}
              </span>
            </div>
          </div>

          <aside className="flex w-full shrink-0 flex-col gap-5 overflow-y-auto border-t border-line bg-surface p-5 lg:w-[24rem] lg:border-l lg:border-t-0">
            {isHero ? (
              <>
                <div className="space-y-1.5">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    Biografi Singkat
                  </p>
                  <p className="font-semibold text-sm text-ink">
                    {JOSEPH_PLATEAU_PROFILE.fullName}
                  </p>
                  <p className="font-mono text-[11px] text-ink-soft">
                    {JOSEPH_PLATEAU_PROFILE.lifespan} · {JOSEPH_PLATEAU_PROFILE.origin}
                  </p>
                  <p className="pt-1 text-xs leading-relaxed text-ink-soft">
                    {JOSEPH_PLATEAU_PROFILE.biography}
                  </p>
                </div>

                <div className="space-y-2 rounded-xl border border-ink/15 bg-canvas p-4">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink">
                    Pencetus Animasi Konvensional · {JOSEPH_PLATEAU_PROFILE.inventionYear}
                  </p>
                  <p className="text-xs leading-relaxed text-ink-soft">
                    {JOSEPH_PLATEAU_PROFILE.conventionalAnimationRole}
                  </p>
                </div>

                <div className="space-y-2.5">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    Prinsip &amp; Penerapan Animasi Konvensional
                  </p>
                  <div className="space-y-2">
                    {JOSEPH_PLATEAU_PROFILE.principles.map((item) => (
                      <div
                        key={item.label}
                        className="rounded-xl border border-line bg-canvas/70 p-3"
                      >
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                          {item.label}
                        </p>
                        <h3 className="mt-0.5 text-xs font-bold text-ink">
                          {item.title}
                        </h3>
                        <p className="mt-1 text-[11px] leading-relaxed text-ink-soft">
                          {item.detail}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    Jejak Perkembangan Pra-Sinema
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {JOSEPH_PLATEAU_PROFILE.legacyTimeline.map((entry) => (
                      <div
                        key={entry.year + entry.device}
                        className="rounded-lg border border-line bg-muted/60 px-2.5 py-2"
                      >
                        <span className="font-mono text-[10px] font-bold text-ink">
                          {entry.year}
                        </span>
                        <p className="text-xs font-semibold text-ink">
                          {entry.device}
                        </p>
                        <p className="text-[10px] text-ink-soft">
                          {entry.creator}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1.5">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    Deskripsi Karya
                  </p>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-ink-soft">
                    {booth.description || 'Tidak ada deskripsi tambahan.'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-canvas p-3.5 text-xs">
                  <div>
                    <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                      Mode Interaksi
                    </p>
                    <p className="mt-1 font-semibold text-ink">
                      {booth.interaction_type}
                      {booth.interaction_type === 'axis_spin' && booth.spin_axis
                        ? ` (Sumbu ${booth.spin_axis.toUpperCase()})`
                        : ''}
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                      RPM (Awal / Maks)
                    </p>
                    <p className="mt-1 font-mono font-bold text-ink">
                      {booth.default_rpm} / {booth.max_rpm} RPM
                    </p>
                  </div>
                </div>

                {hasPoster && (
                  <div className="space-y-2">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                      Poster Pendamping
                    </p>
                    <button
                      type="button"
                      onClick={handleSwitchToPoster}
                      className="group block w-full overflow-hidden rounded-xl border border-line bg-canvas p-2 text-left transition hover:border-ink"
                    >
                      <div className="overflow-hidden rounded-lg bg-muted">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={booth.poster_url}
                          alt={`Pratinjau poster ${booth.title}`}
                          className="max-h-48 w-full object-contain transition duration-200 group-hover:scale-[1.02]"
                        />
                      </div>
                      <span className="mt-2 block text-center font-mono text-[11px] font-bold uppercase tracking-wider text-ink">
                        Buka Poster Resolusi Penuh →
                      </span>
                    </button>
                  </div>
                )}
              </>
            )}
          </aside>
        </div>

        {/* Footer RPM control deck for artworks, or clean curatorial footer for Hero */}
        {!isHero ? (
          <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-line bg-canvas px-5 py-3.5 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={togglePlaying}
                disabled={!supportsRotation}
                className={`min-h-[40px] rounded-lg px-4 py-2 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  isPlaying && supportsRotation
                    ? 'bg-ink text-canvas hover:bg-ink-soft'
                    : 'border border-ink/15 bg-accent text-ink hover:bg-accent-hover'
                }`}
              >
                {isPlaying ? 'Pause' : 'Play'}
              </button>
              <span className="text-xs text-ink-soft">
                Mode:{' '}
                <strong className="font-mono text-ink">
                  {booth.interaction_type}
                </strong>
                {booth.interaction_type === 'axis_spin' && booth.spin_axis
                  ? ` (Sumbu ${booth.spin_axis.toUpperCase()})`
                  : ''}
              </span>
            </div>

            <div className="flex min-w-[240px] flex-1 items-center gap-3 sm:max-w-lg">
              <label
                htmlFor="inspect-rpm-slider"
                className="whitespace-nowrap font-mono text-[11px] font-bold uppercase tracking-wider text-ink-soft"
              >
                Kecepatan RPM
              </label>
              <input
                id="inspect-rpm-slider"
                aria-label="Kecepatan RPM"
                type="range"
                min={0}
                max={booth.max_rpm}
                step={1}
                value={inspectRpm}
                disabled={!supportsRotation}
                onChange={(event) => setInspectRpm(Number(event.target.value))}
                className="w-full accent-ink disabled:opacity-50"
              />
              <span
                className={`w-24 shrink-0 rounded-full border px-2.5 py-1 text-center font-mono text-xs font-bold ${
                  supportsRotation && isPlaying && inspectRpm > 0
                    ? 'border-ink/15 bg-accent text-ink'
                    : 'border-line bg-surface text-ink'
                }`}
              >
                {inspectRpm} RPM
              </span>
            </div>
          </footer>
        ) : (
          <footer className="flex items-center justify-between gap-3 border-t border-line bg-canvas px-5 py-3.5 sm:px-6">
            <span className="font-mono text-[11px] text-ink-soft">
              Koleksi Centerpiece · Galeri Perangkat Animasi Pra-Sinema
            </span>
            <Button variant="primary" size="sm" onClick={closeInspection}>
              Kembali ke Galeri
            </Button>
          </footer>
        )}
      </div>
    </div>
  );
}

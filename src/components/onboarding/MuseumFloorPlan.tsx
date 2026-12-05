import React from 'react';
import { THEME_HEX } from '@/lib/constants/theme';

/**
 * Top-down plan of the real museum layout (same rooms as the in-world kiosk
 * map `kiosk_map_frame_a.png`, but mirrored east-west to match the 3D world):
 * nine zones joined by corridors,
 * the visitor starting in the Lobby. Coordinates are in the kiosk map's space.
 */
type Room =
  | { kind: 'rect'; name: string; x: number; y: number; w: number; h: number; main?: boolean }
  | { kind: 'circle'; name: string; cx: number; cy: number; r: number; main?: boolean }
  | { kind: 'octagon'; name: string; cx: number; cy: number; r: number; cut: number };

export const MUSEUM_ROOMS: readonly Room[] = [
  { kind: 'rect', name: 'Ruang A', x: 1108, y: 485, w: 348, h: 256 },
  { kind: 'rect', name: 'Hall Utama', x: 614, y: 485, w: 424, h: 302, main: true },
  { kind: 'rect', name: 'Ruang B', x: 198, y: 485, w: 348, h: 286 },
  { kind: 'rect', name: 'Galeri', x: 1141, y: 808, w: 315, h: 585 },
  { kind: 'circle', name: 'Courtyard', cx: 828, cy: 1028, r: 183 },
  { kind: 'octagon', name: 'Oktagon', cx: 365, cy: 1038, r: 168, cut: 100 },
  { kind: 'rect', name: 'Lobby', x: 540, y: 1326, w: 574, h: 390 },
  { kind: 'circle', name: 'Bulat 1', cx: 1321, cy: 1565, r: 158 },
  { kind: 'circle', name: 'Bulat 2', cx: 333, cy: 1566, r: 158 },
];

/** Corridor strips [x, y, w, h] between zones. */
const CORRIDORS: ReadonlyArray<readonly [number, number, number, number]> = [
  [1032, 548, 82, 136],
  [540, 548, 80, 136],
  [1231, 735, 134, 80],
  [762, 780, 129, 80],
  [302, 765, 127, 110],
  [995, 965, 152, 135],
  [526, 965, 132, 135],
  [762, 1195, 129, 136],
  [302, 1200, 127, 215],
  [1254, 1388, 130, 26],
  [1108, 1497, 76, 135],
  [470, 1497, 76, 135],
];

function octagonPoints(cx: number, cy: number, r: number, cut: number): string {
  const x0 = cx - r;
  const x1 = cx + r;
  const y0 = cy - r;
  const y1 = cy + r;
  return [
    [x0 + cut, y0],
    [x1 - cut, y0],
    [x1, y0 + cut],
    [x1, y1 - cut],
    [x1 - cut, y1],
    [x0 + cut, y1],
    [x0, y1 - cut],
    [x0, y0 + cut],
  ]
    .map((p) => p.join(','))
    .join(' ');
}

export interface MuseumFloorPlanProps {
  /** Extra SVG content drawn on top of the plan, in the same coordinate space. */
  overlay?: React.ReactNode;
  /** Hide the "ANDA DI SINI" marker (e.g. when slots are drawn on the plan). */
  hideYouAreHere?: boolean;
  className?: string;
}

export function MuseumFloorPlan({
  overlay,
  hideYouAreHere = false,
  className = 'h-auto w-full',
}: MuseumFloorPlanProps = {}): React.JSX.Element {
  const { canvas, line, ink, surface, muted, accent, success } = THEME_HEX;
  const roomFill = (main?: boolean) => (main ? ink : '#2F2F32');
  const label = {
    textAnchor: 'middle' as const,
    fontFamily: 'Barlow Condensed, sans-serif',
    fontWeight: 700,
    fill: canvas,
    letterSpacing: 1,
  };

  return (
    <svg
      viewBox="90 440 1480 1350"
      aria-hidden="true"
      className={className}
    >
      <rect x="90" y="440" width="1480" height="1350" rx="28" fill={canvas} stroke={line} strokeWidth="6" />

      {CORRIDORS.map(([x, y, w, h]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} fill={muted} stroke={line} strokeWidth="4" />
      ))}

      {MUSEUM_ROOMS.map((room) => {
        if (room.kind === 'rect') {
          return (
            <g key={room.name}>
              <rect x={room.x} y={room.y} width={room.w} height={room.h} rx="6" fill={roomFill(room.main)} stroke={ink} strokeWidth="8" />
              <text x={room.x + room.w / 2} y={room.name === 'Lobby' ? room.y + 80 : room.y + room.h / 2 + 18} fontSize={room.main ? 76 : 62} {...label}>
                {room.name}
              </text>
            </g>
          );
        }
        if (room.kind === 'circle') {
          const isCourtyard = room.name === 'Courtyard';
          return (
            <g key={room.name}>
              <circle cx={room.cx} cy={room.cy} r={room.r} fill={isCourtyard ? surface : roomFill()} stroke={ink} strokeWidth="8" />
              {isCourtyard && (
                <circle cx={room.cx} cy={room.cy} r={room.r - 40} fill="none" stroke={ink} strokeWidth="4" strokeDasharray="14 12" />
              )}
              <text
                x={room.cx}
                y={room.cy + (isCourtyard ? -30 : 18)}
                fontSize={isCourtyard ? 58 : 62}
                {...label}
                fill={isCourtyard ? ink : canvas}
              >
                {room.name}
              </text>
              {isCourtyard && (
                <text x={room.cx} y={room.cy + 22} fontSize="40" textAnchor="middle" fontFamily="Plus Jakarta Sans, sans-serif" fill={ink}>
                  titik temu
                </text>
              )}
            </g>
          );
        }
        return (
          <g key={room.name}>
            <polygon points={octagonPoints(room.cx, room.cy, room.r, room.cut)} fill={surface} stroke={ink} strokeWidth="8" />
            <text x={room.cx} y={room.cy + 18} fontSize="62" {...label} fill={ink}>
              {room.name}
            </text>
          </g>
        );
      })}

      {/* "You are here": visitor spawns in the Lobby. */}
      {!hideYouAreHere && (
        <>
          <circle cx="827" cy="1520" r="46" fill={surface} stroke={success} strokeWidth="9" />
          <circle cx="827" cy="1520" r="20" fill={success} />
          <text x="827" y="1632" fontSize="44" {...label} fill={accent} fontFamily="Space Mono, monospace" letterSpacing={4}>
            ANDA DI SINI
          </text>
        </>
      )}

      {/* Compass */}
      <text x="1508" y="520" fontSize="40" textAnchor="middle" fontFamily="Space Mono, monospace" fontWeight={700} fill={ink}>
        U
      </text>
      <path d="M1508 540 L1522 585 L1508 573 L1494 585 Z" fill={ink} />

      {overlay}
    </svg>
  );
}

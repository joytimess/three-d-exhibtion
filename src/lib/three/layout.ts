import {
  BLENDER_NODE_NAMES,
  BOOTHS_PER_SEGMENT,
  PEDESTAL_HEIGHT,
  SEGMENT_LENGTH,
} from '@/lib/constants/exhibition';

export type BoothLoadZone = 'active' | 'placeholder' | 'dispose';

export interface BoothTransform {
  segmentIndex: number;
  localSlot: number;
  side: -1 | 1;
  row: 0 | 1;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  modelNodeName: string;
  posterNodeName: string;
}

const BOOTH_OFFSET_X = 4.0;
const BOOTH_ROW_SPACING = 6.0;
const BOOTH_FIRST_ROW_Z_OFFSET = 3.0;

export function calculateSegmentCount(approvedBoothCount: number): number {
  if (!Number.isFinite(approvedBoothCount) || approvedBoothCount <= 0) {
    return 1;
  }
  return Math.max(1, Math.ceil(approvedBoothCount / BOOTHS_PER_SEGMENT));
}

export function calculateEndCapZ(segmentCount: number): number {
  const safeSegments = Number.isFinite(segmentCount)
    ? Math.max(1, Math.floor(segmentCount))
    : 1;
  return -(safeSegments * SEGMENT_LENGTH);
}

export function calculateBoothTransform(slotIndex: number): BoothTransform {
  if (!Number.isInteger(slotIndex) || slotIndex < 0) {
    throw new RangeError(`slotIndex must be a non-negative integer, received ${slotIndex}`);
  }

  const segmentIndex = Math.floor(slotIndex / BOOTHS_PER_SEGMENT);
  const localSlot = slotIndex % BOOTHS_PER_SEGMENT;
  const side: -1 | 1 = localSlot % 2 === 0 ? -1 : 1;
  const row: 0 | 1 = Math.floor(localSlot / 2) === 0 ? 0 : 1;

  const x = side * BOOTH_OFFSET_X;
  const y = PEDESTAL_HEIGHT;
  const z = -(segmentIndex * SEGMENT_LENGTH + row * BOOTH_ROW_SPACING + BOOTH_FIRST_ROW_Z_OFFSET);
  const rotationY = -side * (Math.PI / 2);

  return {
    segmentIndex,
    localSlot,
    side,
    row,
    x,
    y,
    z,
    rotationY,
    modelNodeName: BLENDER_NODE_NAMES.slotModels[localSlot],
    posterNodeName: BLENDER_NODE_NAMES.slotPosters[localSlot],
  };
}

export function getCameraSegmentIndex(cameraZ: number, segmentCount: number): number {
  const safeSegments = Number.isFinite(segmentCount)
    ? Math.max(1, Math.floor(segmentCount))
    : 1;
  if (!Number.isFinite(cameraZ)) {
    return 0;
  }
  const raw = Math.floor(-cameraZ / SEGMENT_LENGTH);
  return Math.min(safeSegments - 1, Math.max(0, raw));
}

export function getBoothLoadZone(boothSegment: number, cameraSegment: number): BoothLoadZone {
  const distance = Math.abs(boothSegment - cameraSegment);
  if (distance <= 1) {
    return 'active';
  }
  if (distance === 2) {
    return 'placeholder';
  }
  return 'dispose';
}

import { describe, it, expect } from 'vitest';
import {
  SEGMENT_WIDTH,
  SEGMENT_LENGTH,
  SEGMENT_HEIGHT,
  CORRIDOR_WIDTH,
  BOOTHS_PER_SEGMENT,
  PEDESTAL_HEIGHT,
  NORMALIZED_MODEL_SIZE,
  STANDING_EYE_HEIGHT,
  SITTING_EYE_HEIGHT,
  MAX_MODEL_BYTES,
  MAX_MODEL_TRIS,
  MAX_POSTER_BYTES,
  STORAGE_BUCKET,
  BLENDER_NODE_NAMES,
} from '@/lib/constants/exhibition';

describe('exhibition constants contract', () => {
  it('matches MASTER_CONTEXT geometry and limits', () => {
    expect(SEGMENT_WIDTH).toBe(12);
    expect(SEGMENT_LENGTH).toBe(12);
    expect(SEGMENT_HEIGHT).toBe(5);
    expect(CORRIDOR_WIDTH).toBe(6);
    expect(BOOTHS_PER_SEGMENT).toBe(4);
    expect(PEDESTAL_HEIGHT).toBe(1.0);
    expect(NORMALIZED_MODEL_SIZE).toBe(0.9);
    expect(STANDING_EYE_HEIGHT).toBe(1.6);
    expect(SITTING_EYE_HEIGHT).toBe(1.18);
    expect(MAX_MODEL_BYTES).toBe(8 * 1024 * 1024);
    expect(MAX_MODEL_TRIS).toBe(80_000);
    expect(MAX_POSTER_BYTES).toBe(3 * 1024 * 1024);
    expect(STORAGE_BUCKET).toBe('exhibition-assets');
  });

  it('locks Blender node naming contract', () => {
    expect(BLENDER_NODE_NAMES.slotModels).toEqual([
      'Slot_Model_01',
      'Slot_Model_02',
      'Slot_Model_03',
      'Slot_Model_04',
    ]);
    expect(BLENDER_NODE_NAMES.slotPosters).toEqual([
      'Slot_Poster_01',
      'Slot_Poster_02',
      'Slot_Poster_03',
      'Slot_Poster_04',
    ]);
    expect(BLENDER_NODE_NAMES.seatPrefix).toBe('Seat_');
    expect(BLENDER_NODE_NAMES.waypointPrefix).toBe('Waypoint_');
    expect(BLENDER_NODE_NAMES.navFloor).toBe('Nav_Floor');
    expect(BLENDER_NODE_NAMES.colliderWall).toBe('Collider_Wall');
  });
});

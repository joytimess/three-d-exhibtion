import { describe, expect, it } from 'vitest';
import {
  calculateBoothTransform,
  calculateEndCapZ,
  calculateSegmentCount,
  getBoothLoadZone,
  getCameraSegmentIndex,
} from '@/lib/three/layout';

describe('Task 1: Auto-Expand Layout Math & Sliding Window Zone Calculator', () => {
  describe('calculateSegmentCount', () => {
    it('returns at least 1 segment even when there are 0 approved booths', () => {
      expect(calculateSegmentCount(0)).toBe(1);
      expect(calculateSegmentCount(-3)).toBe(1);
    });

    it('expands segments in multiples of K=4 booths per segment', () => {
      expect(calculateSegmentCount(1)).toBe(1);
      expect(calculateSegmentCount(4)).toBe(1);
      expect(calculateSegmentCount(5)).toBe(2);
      expect(calculateSegmentCount(8)).toBe(2);
      expect(calculateSegmentCount(9)).toBe(3);
    });
  });

  describe('calculateEndCapZ', () => {
    it('places End_Cap dynamically at -(S * 12)m', () => {
      expect(calculateEndCapZ(1)).toBe(-12);
      expect(calculateEndCapZ(2)).toBe(-24);
      expect(calculateEndCapZ(5)).toBe(-60);
    });
  });

  describe('calculateBoothTransform', () => {
    it('places slot_index 0 at left-front of segment 0 facing the corridor', () => {
      expect(calculateBoothTransform(0)).toEqual({
        segmentIndex: 0,
        localSlot: 0,
        side: -1,
        row: 0,
        x: -4,
        y: 1.0,
        z: -3,
        rotationY: Math.PI / 2,
        modelNodeName: 'Slot_Model_01',
        posterNodeName: 'Slot_Poster_01',
      });
    });

    it('places slot_index 1 at right-front of segment 0', () => {
      const transform = calculateBoothTransform(1);
      expect(transform.side).toBe(1);
      expect(transform.row).toBe(0);
      expect(transform.x).toBe(4);
      expect(transform.z).toBe(-3);
      expect(transform.rotationY).toBe(-Math.PI / 2);
      expect(transform.modelNodeName).toBe('Slot_Model_02');
      expect(transform.posterNodeName).toBe('Slot_Poster_02');
    });

    it('places slot_index 2 and 3 in the back row of segment 0', () => {
      const slot2 = calculateBoothTransform(2);
      expect(slot2.row).toBe(1);
      expect(slot2.side).toBe(-1);
      expect(slot2.x).toBe(-4);
      expect(slot2.z).toBe(-9);
      expect(slot2.modelNodeName).toBe('Slot_Model_03');
      expect(slot2.posterNodeName).toBe('Slot_Poster_03');

      const slot3 = calculateBoothTransform(3);
      expect(slot3.row).toBe(1);
      expect(slot3.side).toBe(1);
      expect(slot3.x).toBe(4);
      expect(slot3.z).toBe(-9);
      expect(slot3.modelNodeName).toBe('Slot_Model_04');
      expect(slot3.posterNodeName).toBe('Slot_Poster_04');
    });

    it('places slot_index 4 (5th booth) at the start of segment 1', () => {
      const transform = calculateBoothTransform(4);
      expect(transform.segmentIndex).toBe(1);
      expect(transform.localSlot).toBe(0);
      expect(transform.x).toBe(-4);
      expect(transform.z).toBe(-15);
      expect(transform.modelNodeName).toBe('Slot_Model_01');
      expect(transform.posterNodeName).toBe('Slot_Poster_01');
    });

    it('throws on negative or non-integer slot_index', () => {
      expect(() => calculateBoothTransform(-1)).toThrow();
      expect(() => calculateBoothTransform(1.5)).toThrow();
    });
  });

  describe('getCameraSegmentIndex', () => {
    it('clamps lobby z > 0 to segment 0 and deep z to S - 1', () => {
      expect(getCameraSegmentIndex(2, 3)).toBe(0);
      expect(getCameraSegmentIndex(0, 3)).toBe(0);
      expect(getCameraSegmentIndex(-11.9, 3)).toBe(0);
      expect(getCameraSegmentIndex(-13, 3)).toBe(1);
      expect(getCameraSegmentIndex(-25, 3)).toBe(2);
      expect(getCameraSegmentIndex(-999, 3)).toBe(2);
    });
  });

  describe('getBoothLoadZone', () => {
    it('classifies d <= 1 as active, d === 2 as placeholder, and d >= 3 as dispose', () => {
      expect(getBoothLoadZone(0, 0)).toBe('active');
      expect(getBoothLoadZone(1, 0)).toBe('active');
      expect(getBoothLoadZone(0, 1)).toBe('active');
      expect(getBoothLoadZone(2, 0)).toBe('placeholder');
      expect(getBoothLoadZone(0, 2)).toBe('placeholder');
      expect(getBoothLoadZone(3, 0)).toBe('dispose');
      expect(getBoothLoadZone(0, 4)).toBe('dispose');
    });
  });
});

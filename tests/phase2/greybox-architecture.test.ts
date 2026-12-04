import React from 'react';
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BLENDER_NODE_NAMES } from '@/lib/constants/exhibition';
import {
  GreyboxArchitecture,
  buildArchitectureAnchors,
} from '@/components/three/GreyboxArchitecture';

vi.mock('@react-three/drei', () => ({
  Text: ({
    children,
    ...props
  }: {
    children?: React.ReactNode;
    [key: string]: unknown;
  }) => React.createElement('div', { 'data-testid': 'drei-text', ...props }, children),
}));

describe('Task 4: Modular Greybox Architecture (InstancedMesh & Blender Contract)', () => {
  describe('buildArchitectureAnchors', () => {
    it('builds End_Cap at -12m, at least 2 corridor waypoints, and at least 1 seat for 1 segment', () => {
      const anchors = buildArchitectureAnchors(1);

      expect(anchors.endCapZ).toBe(-12);
      expect(anchors.waypoints.length).toBeGreaterThanOrEqual(2);
      expect(anchors.waypoints[0]?.id).toBe('Waypoint_01');
      expect(anchors.waypoints[1]?.id).toBe('Waypoint_02');
      for (const wp of anchors.waypoints) {
        expect(wp.position[0]).toBe(0);
      }

      expect(anchors.seats.length).toBeGreaterThanOrEqual(1);
      expect(anchors.seats[0]?.id).toBe('Seat_01');
    });

    it('expands anchors cleanly across 3 segments with unique sequential waypoint IDs', () => {
      const anchors = buildArchitectureAnchors(3);

      expect(anchors.endCapZ).toBe(-36);
      const coveredSegments = new Set(anchors.waypoints.map((w) => w.segmentIndex));
      expect(coveredSegments.has(0)).toBe(true);
      expect(coveredSegments.has(1)).toBe(true);
      expect(coveredSegments.has(2)).toBe(true);

      const ids = anchors.waypoints.map((w) => w.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids[0]).toBe('Waypoint_01');
      expect(ids[ids.length - 1]).toBe(
        `Waypoint_${String(ids.length).padStart(2, '0')}`
      );
    });
  });

  describe('GreyboxArchitecture component', () => {
    it('marks Nav_Floor, Collider_Wall, Start_Cap, End_Cap and shows empty-gallery board when approvedCount === 0', () => {
      const consoleErrorSpy = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      const { container, getByText } = render(
        React.createElement(GreyboxArchitecture, {
          segmentCount: 1,
          approvedCount: 0,
        })
      );

      expect(
        container.querySelector(`[name="${BLENDER_NODE_NAMES.navFloor}"]`)
      ).not.toBeNull();
      expect(
        container.querySelector(`[name="${BLENDER_NODE_NAMES.colliderWall}"]`)
      ).not.toBeNull();
      expect(container.querySelector('[name="Start_Cap"]')).not.toBeNull();
      expect(container.querySelector('[name="End_Cap"]')).not.toBeNull();
      expect(getByText(/Belum ada karya tayang/i)).toBeTruthy();

      consoleErrorSpy.mockRestore();
    });

    it('hides the empty-gallery notice when approvedCount > 0', () => {
      const consoleErrorSpy = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {});

      const { queryByText } = render(
        React.createElement(GreyboxArchitecture, {
          segmentCount: 2,
          approvedCount: 5,
        })
      );

      expect(queryByText(/Belum ada karya tayang/i)).toBeNull();
      consoleErrorSpy.mockRestore();
    });
  });
});

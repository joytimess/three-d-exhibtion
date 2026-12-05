import { create } from 'zustand';
import {
  calculateSegmentCount,
  getCameraSegmentIndex,
} from '@/lib/three/layout';
import type { SlotAnchor, WalkBounds } from '@/lib/three/layoutC';
import type { LayoutCRegistry } from '@/lib/three/layoutCRegistry';
import type { BoothWithCategory } from '@/types/database';
import {
  HERO_EXHIBIT_ID,
  resolveInspectableBooth,
} from '@/lib/exhibition/heroExhibit';

export type InspectionModalMode = 'none' | 'poster' | 'inspect3d';

export interface CameraPose {
  position: [number, number, number];
  yaw: number;
  pitch: number;
}

export interface ExhibitionState {
  booths: BoothWithCategory[];
  segmentCount: number;
  cameraSegment: number;
  slotAnchors: SlotAnchor[];
  walkBounds: WalkBounds | null;
  activeModal: InspectionModalMode;
  selectedBoothId: string | null;
  inspectRpm: number;
  isPlaying: boolean;
  cameraReturnPose: CameraPose | null;
  /** Typed node registry of museum_layout_c; null until loaded or after unmount. */
  layoutRegistry: LayoutCRegistry | null;
  /** Exact contract node names missing from the loaded museum GLB. */
  layoutContractMissing: string[];
  setBooths: (booths: BoothWithCategory[]) => void;
  setLayoutAnchors: (slots: SlotAnchor[], bounds: WalkBounds) => void;
  setLayoutRegistry: (registry: LayoutCRegistry | null) => void;
  setLayoutContractMissing: (missing: string[]) => void;
  updateCameraZ: (cameraZ: number) => void;
  openPoster: (boothId: string, returnPose: CameraPose) => void;
  openInspect3D: (boothId: string, returnPose: CameraPose) => void;
  openHeroInspect: (returnPose: CameraPose) => void;
  setInspectRpm: (rpm: number) => void;
  togglePlaying: () => void;
  closeInspection: () => void;
}

function computeRequiredCapacity(booths: BoothWithCategory[]): number {
  let maxCapacity = booths.length;
  for (const booth of booths) {
    if (booth.slot_index !== null && booth.slot_index + 1 > maxCapacity) {
      maxCapacity = booth.slot_index + 1;
    }
  }
  return maxCapacity;
}

export const useExhibitionStore = create<ExhibitionState>((set, get) => ({
  booths: [],
  segmentCount: 1,
  cameraSegment: 0,
  slotAnchors: [],
  walkBounds: null,
  activeModal: 'none',
  selectedBoothId: null,
  inspectRpm: 0,
  isPlaying: false,
  cameraReturnPose: null,
  layoutRegistry: null,
  layoutContractMissing: [],

  setLayoutRegistry: (registry) => {
    set({ layoutRegistry: registry });
  },

  setLayoutContractMissing: (missing) => {
    set({ layoutContractMissing: missing });
  },

  setBooths: (booths) => {
    const segmentCount = calculateSegmentCount(computeRequiredCapacity(booths));
    const currentCameraSegment = Math.min(get().cameraSegment, segmentCount - 1);
    set({
      booths,
      segmentCount,
      cameraSegment: Math.max(0, currentCameraSegment),
    });
  },

  setLayoutAnchors: (slots, bounds) => {
    set({
      slotAnchors: slots,
      walkBounds: bounds,
    });
  },

  updateCameraZ: (cameraZ) => {
    const { segmentCount, cameraSegment } = get();
    const nextSegment = getCameraSegmentIndex(cameraZ, segmentCount);
    if (nextSegment !== cameraSegment) {
      set({ cameraSegment: nextSegment });
    }
  },

  openPoster: (boothId, returnPose) => {
    set({
      activeModal: 'poster',
      selectedBoothId: boothId,
      cameraReturnPose: returnPose,
    });
  },

  openInspect3D: (boothId, returnPose) => {
    const booth = get().booths.find((b) => b.id === boothId);
    const defaultRpm = booth ? Math.max(0, booth.default_rpm) : 0;
    set({
      activeModal: 'inspect3d',
      selectedBoothId: boothId,
      cameraReturnPose: returnPose,
      inspectRpm: defaultRpm,
      isPlaying: defaultRpm > 0,
    });
  },

  openHeroInspect: (returnPose) => {
    set({
      activeModal: 'inspect3d',
      selectedBoothId: HERO_EXHIBIT_ID,
      cameraReturnPose: returnPose,
      inspectRpm: 0,
      isPlaying: false,
    });
  },

  setInspectRpm: (rpm) => {
    const { booths, selectedBoothId } = get();
    const booth = resolveInspectableBooth(selectedBoothId, booths);
    const maxRpm = booth ? Math.max(0, booth.max_rpm) : Number.POSITIVE_INFINITY;
    const clamped = Number.isFinite(rpm)
      ? Math.min(maxRpm, Math.max(0, rpm))
      : 0;
    set({ inspectRpm: clamped });
  },

  togglePlaying: () => {
    set((state) => ({ isPlaying: !state.isPlaying }));
  },

  closeInspection: () => {
    set({
      activeModal: 'none',
      selectedBoothId: null,
      isPlaying: false,
    });
  },
}));

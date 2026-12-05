import type { SlotAnchor } from '@/lib/three/layoutC';
import { slotNodeName } from '@/lib/three/layoutCContract';

export interface SlotModelGroupProps {
  name: string;
  position: [number, number, number];
  rotation: [number, number, number];
  userData: { boothId: string; interactable: 'model' };
}

/**
 * Props for the group that holds a booth model on its Slot_Model_NN anchor.
 * The anchor's y is already the pedestal top (1.0 m), so the model's bottom sits there.
 */
export function slotModelGroupProps(
  slotIndex: number,
  anchor: SlotAnchor,
  boothId: string
): SlotModelGroupProps {
  return {
    name: slotNodeName('Model', slotIndex),
    position: [anchor.position[0], anchor.position[1], anchor.position[2]],
    rotation: [0, anchor.yaw, 0],
    userData: { boothId, interactable: 'model' },
  };
}

'use client';

/**
 * Temporary stub (plan-02 Task 4). The old DOM-listener seat picker depended
 * on resolveSeatClickHit, which was removed. Plan-02 Task 9 rewrites this as
 * the seat-flow controller driven by useLocomotionStore.
 */
export interface SofaInteractionProps {
  enabled?: boolean;
  onSit: (
    seatId: string,
    pose: { position: [number, number, number]; yaw: number }
  ) => void;
  onStand: () => void;
}

export function SofaInteraction(_props: SofaInteractionProps): null {
  return null;
}

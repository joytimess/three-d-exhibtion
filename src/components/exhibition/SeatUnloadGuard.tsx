'use client';

import { useEffect } from 'react';
import { releaseSeatOnUnload } from '@/lib/multiplayer/seatLockClient';
import type { SupabaseEnv } from '@/lib/supabase/env';
import { useLocomotionStore } from '@/stores/locomotionStore';

export interface SeatUnloadGuardProps {
  env: SupabaseEnv;
  getRoomId: () => string;
  playerId: string;
  fetchFn?: typeof fetch;
}

/**
 * Frees a held seat when the page is hidden or closed, so a closed tab does not
 * keep the seat for the 15 s lease (plan-03 Task 4). Renders nothing.
 */
export function SeatUnloadGuard({
  env,
  getRoomId,
  playerId,
  fetchFn,
}: SeatUnloadGuardProps) {
  useEffect(() => {
    const onPageHide = () => {
      const { mode } = useLocomotionStore.getState();
      if (mode !== 'SITTING' && mode !== 'SEAT_PENDING') return;
      releaseSeatOnUnload(env, getRoomId(), playerId, fetchFn);
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [env, getRoomId, playerId, fetchFn]);

  return null;
}

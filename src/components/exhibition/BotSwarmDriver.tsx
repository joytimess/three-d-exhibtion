'use client';

import { useEffect } from 'react';
import { createBotSwarm, parseBotCount } from '@/lib/multiplayer/botSwarm';
import { BROADCAST_INTERVAL_MS } from '@/lib/multiplayer/protocol';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';

/**
 * Dev-only stress driver (`?bots=N`). Bot poses enter the multiplayer store through
 * upsertRemotePose, the same path real remote players use, and are removed on unmount.
 * parseBotCount returns 0 in production, so the driver stays off there.
 */
export function BotSwarmDriver(): null {
  const registry = useExhibitionStore((s) => s.layoutRegistry);
  const walkBounds = useExhibitionStore((s) => s.walkBounds);

  useEffect(() => {
    const count = parseBotCount(window.location.search, process.env.NODE_ENV);
    if (count <= 0 || !registry || !walkBounds) return;

    const swarm = createBotSwarm(count, walkBounds, registry.seats);
    let lastMs = performance.now();
    const handle = window.setInterval(() => {
      const now = performance.now();
      const dtSeconds = (now - lastMs) / 1000;
      lastMs = now;
      for (const pose of swarm.tick(Date.now(), dtSeconds)) {
        useMultiplayerStore.getState().upsertRemotePose(pose);
      }
    }, BROADCAST_INTERVAL_MS);

    return () => {
      window.clearInterval(handle);
      for (const id of swarm.ids) {
        useMultiplayerStore.getState().removeRemotePlayer(id);
      }
    };
  }, [registry, walkBounds]);

  return null;
}

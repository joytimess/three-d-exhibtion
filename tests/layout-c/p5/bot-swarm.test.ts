import React from 'react';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BotSwarmDriver } from '@/components/exhibition/BotSwarmDriver';
import {
  BOT_MAX,
  BOT_MAX_SITTING,
  createBotSwarm,
  parseBotCount,
} from '@/lib/multiplayer/botSwarm';
import { BROADCAST_INTERVAL_MS } from '@/lib/multiplayer/protocol';
import { SEAT_NODE_IDS, type SeatNodeId } from '@/lib/three/layoutCContract';
import type { SeatAnchorC, LayoutCRegistry } from '@/lib/three/layoutCRegistry';
import type { WalkBounds } from '@/lib/three/layoutC';
import { useExhibitionStore } from '@/stores/exhibitionStore';
import { useMultiplayerStore } from '@/stores/multiplayerStore';

/** Deterministic PRNG so every run walks the same paths. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BOUNDS: WalkBounds = { minX: -6, maxX: 6, minZ: -4, maxZ: 4 };

// All ten seats sit inside the bounds, including Lounge_01, which bots must never take.
const seats = Object.fromEntries(
  SEAT_NODE_IDS.map((id, i): [SeatNodeId, SeatAnchorC] => [
    id,
    { id, position: [-5 + (i % 5) * 2.5, 0.45, i < 5 ? -2 : 2], nodeYaw: 0 },
  ])
) as Record<SeatNodeId, SeatAnchorC>;

const DT = 0.1;
const TICKS = 600;

describe('Plan-05 Task 3: dev-only bot swarm', () => {
  it('never runs in production', () => {
    expect(parseBotCount('?bots=19', 'production')).toBe(0);
  });

  it('parses the bots query and clamps it to 1..19', () => {
    expect(parseBotCount('?bots=19', 'development')).toBe(19);
    expect(parseBotCount('?bots=50', 'development')).toBe(BOT_MAX);
    expect(parseBotCount('?bots=abc', 'development')).toBe(0);
    expect(parseBotCount('', 'development')).toBe(0);
    expect(parseBotCount('?bots=0', 'development')).toBe(0);
    expect(parseBotCount('?bots=-3', 'development')).toBe(0);
  });

  it('bots stay in bounds', () => {
    const swarm = createBotSwarm(19, BOUNDS, seats, mulberry32(1));
    for (let t = 0; t < TICKS; t++) {
      for (const p of swarm.tick(t * 100, DT)) {
        expect(p.x).toBeGreaterThanOrEqual(BOUNDS.minX);
        expect(p.x).toBeLessThanOrEqual(BOUNDS.maxX);
        expect(p.z).toBeGreaterThanOrEqual(BOUNDS.minZ);
        expect(p.z).toBeLessThanOrEqual(BOUNDS.maxZ);
      }
    }
  });

  it('bots leave seats free: at most 4 sit, never Seat_Lounge_01, one bot per seat', () => {
    const swarm = createBotSwarm(19, BOUNDS, seats, mulberry32(7));
    for (let t = 0; t < TICKS; t++) {
      const sitting = swarm.tick(t * 100, DT).filter((p) => p.state === 'sitting');
      expect(sitting.length).toBeLessThanOrEqual(BOT_MAX_SITTING);
      const seatIds = sitting.map((p) => p.seatId);
      expect(seatIds).not.toContain('Seat_Lounge_01');
      expect(new Set(seatIds).size).toBe(seatIds.length);
    }
  });

  it('actually sits some bots, so the seat limit is not trivially met', () => {
    const swarm = createBotSwarm(19, BOUNDS, seats, mulberry32(7));
    let everSat = 0;
    for (let t = 0; t < TICKS; t++) {
      everSat = Math.max(
        everSat,
        swarm.tick(t * 100, DT).filter((p) => p.state === 'sitting').length
      );
    }
    expect(everSat).toBeGreaterThan(0);
  });

  it('walks at 2.8 m/s at most', () => {
    const swarm = createBotSwarm(19, BOUNDS, seats, mulberry32(3));
    let prev = new Map<string, { x: number; z: number }>();
    for (let t = 0; t < TICKS; t++) {
      for (const p of swarm.tick(t * 100, DT)) {
        const last = prev.get(p.id);
        if (last) {
          const moved = Math.hypot(p.x - last.x, p.z - last.z);
          expect(moved).toBeLessThanOrEqual(2.8 * DT + 1e-6);
        }
        prev.set(p.id, { x: p.x, z: p.z });
      }
    }
  });

  it('uses stable ids and nicknames', () => {
    const swarm = createBotSwarm(3, BOUNDS, seats, mulberry32(1));
    expect(swarm.ids).toEqual(['bot-01', 'bot-02', 'bot-03']);
    const first = swarm.tick(0, DT);
    expect(first.map((p) => p.nickname)).toEqual(['Bot 01', 'Bot 02', 'Bot 03']);
  });

  it('cycles through all three avatar presets', () => {
    const swarm = createBotSwarm(19, BOUNDS, seats, mulberry32(1));
    const presets = new Set(swarm.tick(0, DT).map((p) => p.avatarPreset));
    expect(presets).toEqual(new Set(['terracotta', 'sage', 'charcoal']));
  });
});

describe('Plan-05 Task 3: BotSwarmDriver feeds the multiplayer store', () => {
  const registry = { seats } as unknown as LayoutCRegistry;

  beforeEach(() => {
    vi.useFakeTimers();
    useExhibitionStore.setState({ layoutRegistry: registry, walkBounds: BOUNDS });
    useMultiplayerStore.setState({ remotePlayers: {} });
    window.history.replaceState({}, '', '/exhibition?bots=3');
  });

  afterEach(() => {
    vi.useRealTimers();
    window.history.replaceState({}, '', '/');
    useExhibitionStore.setState({ layoutRegistry: null, walkBounds: null });
    useMultiplayerStore.setState({ remotePlayers: {} });
  });

  it('adds bot poses as remote players and removes them on unmount', () => {
    const view = render(React.createElement(BotSwarmDriver));

    act(() => {
      vi.advanceTimersByTime(BROADCAST_INTERVAL_MS);
    });
    expect(Object.keys(useMultiplayerStore.getState().remotePlayers).sort()).toEqual([
      'bot-01',
      'bot-02',
      'bot-03',
    ]);

    view.unmount();
    expect(Object.keys(useMultiplayerStore.getState().remotePlayers)).toEqual([]);
  });

  it('stays off without the bots query', () => {
    window.history.replaceState({}, '', '/exhibition');
    render(React.createElement(BotSwarmDriver));

    act(() => {
      vi.advanceTimersByTime(BROADCAST_INTERVAL_MS * 5);
    });

    expect(Object.keys(useMultiplayerStore.getState().remotePlayers)).toEqual([]);
  });
});

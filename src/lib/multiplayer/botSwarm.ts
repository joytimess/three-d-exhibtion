import { AVATAR_PRESETS } from '@/lib/multiplayer/avatarPresets';
import type { AvatarState, PlayerPosePayload } from '@/lib/multiplayer/protocol';
import type { WalkBounds } from '@/lib/three/layoutC';
import type { SeatNodeId } from '@/lib/three/layoutCContract';
import type { SeatAnchorC, SeatAnchorMap } from '@/lib/three/layoutCRegistry';
import { clampFrameDelta } from '@/lib/three/rpm';

/** One local visitor plus 19 bots fills the 20-player room. */
export const BOT_MAX = 19;
/** Bots that may sit at once, so a tester can always find a free seat. */
export const BOT_MAX_SITTING = 4;

const BOT_WALK_SPEED_MPS = 2.8;
const BOT_IDLE_MIN_S = 1;
const BOT_IDLE_MAX_S = 3;
const BOT_SIT_CHANCE = 0.3;
const BOT_SIT_MIN_S = 8;
const BOT_SIT_MAX_S = 15;
/** Left free for the human tester, who needs a seat that is never taken by a bot. */
const RESERVED_SEAT: SeatNodeId = 'Seat_Lounge_01';

export interface BotSwarm {
  tick(nowMs: number, dtSeconds: number): PlayerPosePayload[];
  readonly ids: readonly string[];
}

/**
 * Bot count from `?bots=N`. Zero, for production builds, missing or invalid values;
 * otherwise clamped to 1..19. Production is refused here regardless of the query.
 */
export function parseBotCount(search: string, nodeEnv: string | undefined): number {
  if (nodeEnv === 'production') return 0;
  const raw = new URLSearchParams(search).get('bots');
  if (raw === null) return 0;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return 0;
  const n = Number(trimmed);
  if (n < 1) return 0;
  return Math.min(n, BOT_MAX);
}

interface Bot {
  id: string;
  nickname: string;
  avatarPreset: string;
  x: number;
  z: number;
  yaw: number;
  state: AvatarState;
  seatId: SeatNodeId | null;
  target: { x: number; z: number } | null;
  /** Seat a walking bot is heading for, or null for a plain wander. */
  seatTarget: SeatNodeId | null;
  /** Idle or sit countdown, in seconds. */
  timerS: number;
}

function randomInRange(rng: () => number, min: number, max: number): number {
  return min + (max - min) * rng();
}

function randomPoint(bounds: WalkBounds, rng: () => number): { x: number; z: number } {
  return {
    x: randomInRange(rng, bounds.minX, bounds.maxX),
    z: randomInRange(rng, bounds.minZ, bounds.maxZ),
  };
}

function isInside(x: number, z: number, bounds: WalkBounds): boolean {
  return x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/**
 * Bots wander inside the walk bounds and sometimes sit at a free seat. Sitting and
 * seat-bound walking both count toward BOT_MAX_SITTING, and Seat_Lounge_01 is never used.
 */
export function createBotSwarm(
  count: number,
  bounds: WalkBounds,
  seats: Readonly<SeatAnchorMap>,
  rng: () => number = Math.random
): BotSwarm {
  const total = Math.min(BOT_MAX, Math.max(0, Math.floor(count)));
  // Only seats inside the bounds are offered, so no bot leaves the walk area to sit.
  const seatPool = (Object.values(seats) as Array<SeatAnchorC | undefined>).filter(
    (seat): seat is SeatAnchorC =>
      Boolean(seat) &&
      seat!.id !== RESERVED_SEAT &&
      isInside(seat!.position[0], seat!.position[2], bounds)
  );
  const claimed = new Set<SeatNodeId>();
  const presets = AVATAR_PRESETS;

  const bots: Bot[] = [];
  for (let i = 0; i < total; i++) {
    const start = randomPoint(bounds, rng);
    bots.push({
      id: `bot-${pad2(i + 1)}`,
      nickname: `Bot ${pad2(i + 1)}`,
      avatarPreset: presets[i % presets.length].id,
      x: start.x,
      z: start.z,
      yaw: 0,
      state: 'idle',
      seatId: null,
      target: null,
      seatTarget: null,
      timerS: randomInRange(rng, BOT_IDLE_MIN_S, BOT_IDLE_MAX_S),
    });
  }

  function chooseNextDestination(bot: Bot): void {
    if (claimed.size < BOT_MAX_SITTING && rng() < BOT_SIT_CHANCE) {
      const free = seatPool.filter((seat) => !claimed.has(seat.id));
      if (free.length > 0) {
        const seat = free[Math.floor(rng() * free.length)];
        claimed.add(seat.id);
        bot.seatTarget = seat.id;
        bot.target = { x: seat.position[0], z: seat.position[2] };
        bot.state = 'walking';
        return;
      }
    }
    bot.seatTarget = null;
    bot.target = randomPoint(bounds, rng);
    bot.state = 'walking';
  }

  function arrive(bot: Bot): void {
    if (bot.seatTarget !== null) {
      const seat = seats[bot.seatTarget];
      if (!seat) {
        bot.state = 'idle';
        bot.timerS = randomInRange(rng, BOT_IDLE_MIN_S, BOT_IDLE_MAX_S);
      } else {
        bot.state = 'sitting';
        bot.seatId = bot.seatTarget;
        bot.x = seat.position[0];
        bot.z = seat.position[2];
        bot.yaw = seat.nodeYaw;
        bot.timerS = randomInRange(rng, BOT_SIT_MIN_S, BOT_SIT_MAX_S);
      }
    } else {
      bot.state = 'idle';
      bot.timerS = randomInRange(rng, BOT_IDLE_MIN_S, BOT_IDLE_MAX_S);
    }
    bot.seatTarget = null;
    bot.target = null;
  }

  function standUp(bot: Bot): void {
    if (bot.seatId !== null) {
      claimed.delete(bot.seatId);
    }
    bot.seatId = null;
    bot.state = 'idle';
    bot.timerS = randomInRange(rng, BOT_IDLE_MIN_S, BOT_IDLE_MAX_S);
  }

  function walk(bot: Bot, target: { x: number; z: number }, dt: number): void {
    const dx = target.x - bot.x;
    const dz = target.z - bot.z;
    const dist = Math.hypot(dx, dz);
    const stepLen = BOT_WALK_SPEED_MPS * dt;
    if (dist <= stepLen) {
      bot.x = target.x;
      bot.z = target.z;
      arrive(bot);
      return;
    }
    bot.x += (dx / dist) * stepLen;
    bot.z += (dz / dist) * stepLen;
    // Forward for yaw is (-sin yaw, -cos yaw), as in seatFlow.
    bot.yaw = Math.atan2(-dx, -dz);
  }

  return {
    ids: bots.map((bot) => bot.id),
    tick(nowMs: number, dtSeconds: number): PlayerPosePayload[] {
      const dt = clampFrameDelta(dtSeconds);
      for (const bot of bots) {
        if (bot.state === 'sitting') {
          bot.timerS -= dt;
          if (bot.timerS <= 0) standUp(bot);
        } else if (bot.state === 'idle') {
          bot.timerS -= dt;
          if (bot.timerS <= 0) chooseNextDestination(bot);
        } else if (bot.target) {
          walk(bot, bot.target, dt);
        }
      }
      return bots.map((bot) => ({
        id: bot.id,
        nickname: bot.nickname,
        avatarPreset: bot.avatarPreset,
        x: bot.x,
        y: 0,
        z: bot.z,
        yaw: bot.yaw,
        state: bot.state,
        seatId: bot.state === 'sitting' ? bot.seatId : null,
        sentAt: nowMs,
      }));
    },
  };
}

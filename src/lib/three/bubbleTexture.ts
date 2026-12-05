import * as THREE from 'three';
import { THEME_HEX } from '@/lib/constants/theme';
import {
  sanitizeChatText,
  sanitizeNickname,
  type AvatarState,
} from '@/lib/multiplayer/protocol';
import { disposeMaterial, disposeTexture } from '@/lib/three/dispose';

/** Nametag height above the avatar root, in metres. */
export const NAMETAG_ANCHOR_Y_STANDING_M = 1.92;
/** Seated avatars are about 0.44 m shorter, so the nametag drops with them. */
export const NAMETAG_ANCHOR_Y_SITTING_M = 1.48;
/** The chat bubble sits this far above its nametag. */
export const CHAT_BUBBLE_GAP_ABOVE_TAG_M = 0.4;

/** Editorial Light Gallery 60-30-10 palette for 3D bubble sprites. */
export const BUBBLE_THEME = {
  surface: THEME_HEX.surface,
  headerBg: THEME_HEX.canvas,
  border: THEME_HEX.ink,
  divider: THEME_HEX.line,
  accent: THEME_HEX.accent,
  senderInk: THEME_HEX.inkSoft,
  bodyInk: THEME_HEX.ink,
  shadow: 'rgba(24, 23, 31, 0.16)',
} as const;

export function nametagAnchorY(state: AvatarState): number {
  return state === 'sitting'
    ? NAMETAG_ANCHOR_Y_SITTING_M
    : NAMETAG_ANCHOR_Y_STANDING_M;
}

export function chatBubbleAnchorY(state: AvatarState): number {
  return nametagAnchorY(state) + CHAT_BUBBLE_GAP_ABOVE_TAG_M;
}

export interface BubbleCanvasTextureResult {
  texture: THREE.CanvasTexture;
  aspect: number;
  width: number;
  height: number;
}

export interface BubbleDisposableResources {
  texture?: THREE.Texture | null;
  material?: THREE.SpriteMaterial | null;
}

const DEFAULT_MAX_CHARS_PER_LINE = 24;
const MIN_CANVAS_WIDTH = 260;
const MAX_CANVAS_WIDTH = 540;
const MARGIN_X = 10;
const MARGIN_TOP = 8;
const PADDING_X = 24;
const HEADER_BAND_HEIGHT = 44;
const BODY_TOP_GAP = 16;
const LINE_HEIGHT = 36;
const BODY_BOTTOM_PAD = 18;
const TAIL_HEIGHT = 18;
const TAIL_HALF_WIDTH = 13;
const CORNER_RADIUS = 18;
const SHADOW_OFFSET_Y = 6;
const HEADER_DOT_RADIUS = 5.5;
const HEADER_DOT_GAP = 10;

const SENDER_FONT = '700 20px "Space Mono", ui-monospace, SFMono-Regular, monospace';
const BODY_FONT =
  '600 28px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';

export function wrapBubbleLines(
  text: string,
  maxCharsPerLine: number = DEFAULT_MAX_CHARS_PER_LINE
): string[] {
  const clean = sanitizeChatText(text);
  if (!clean) {
    return [];
  }

  const limit = Number.isFinite(maxCharsPerLine)
    ? Math.max(4, Math.floor(maxCharsPerLine))
    : DEFAULT_MAX_CHARS_PER_LINE;

  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  const pushLongWord = (word: string) => {
    const chars = Array.from(word);
    for (let i = 0; i < chars.length; i += limit) {
      lines.push(chars.slice(i, i + limit).join(''));
    }
  };

  for (const word of words) {
    if (!word) {
      continue;
    }

    if (Array.from(word).length > limit) {
      if (current) {
        lines.push(current);
        current = '';
      }
      pushLongWord(word);
      continue;
    }

    if (!current) {
      current = word;
      continue;
    }

    const candidate = `${current} ${word}`;
    if (Array.from(candidate).length <= limit) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }

  if (current) {
    lines.push(current);
  }

  return lines;
}

function traceRoundedBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  tailHeight: number
): void {
  const r = Math.min(radius, w / 2, h / 2);
  const centerX = x + w / 2;

  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(centerX + TAIL_HALF_WIDTH, y + h);
  ctx.lineTo(centerX, y + h + tailHeight);
  ctx.lineTo(centerX - TAIL_HALF_WIDTH, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function measureContentWidth(
  ctx: CanvasRenderingContext2D | null,
  sender: string,
  lines: string[]
): number {
  const dotAdvance = HEADER_DOT_RADIUS * 2 + HEADER_DOT_GAP;
  if (ctx && typeof ctx.measureText === 'function') {
    ctx.font = SENDER_FONT;
    const senderWidth = (ctx.measureText(sender)?.width ?? sender.length * 13) + dotAdvance;
    ctx.font = BODY_FONT;
    let maxBody = 0;
    for (const line of lines) {
      const w = ctx.measureText(line)?.width ?? line.length * 17;
      if (w > maxBody) maxBody = w;
    }
    return Math.max(senderWidth, maxBody);
  }

  const senderEstimate = Array.from(sender).length * 13 + dotAdvance;
  const maxBodyEstimate = lines.reduce(
    (acc, line) => Math.max(acc, Array.from(line).length * 17),
    0
  );
  return Math.max(senderEstimate, maxBodyEstimate);
}

export function createBubbleCanvasTexture(
  senderName: string,
  text: string
): BubbleCanvasTextureResult {
  const safeSender = sanitizeNickname(senderName, 'Tamu');
  const lines = wrapBubbleLines(text, DEFAULT_MAX_CHARS_PER_LINE);
  const displayLines = lines.length > 0 ? lines : ['...'];

  const bodyHeight =
    HEADER_BAND_HEIGHT +
    BODY_TOP_GAP +
    displayLines.length * LINE_HEIGHT +
    BODY_BOTTOM_PAD;
  const totalHeight = MARGIN_TOP + bodyHeight + TAIL_HEIGHT + SHADOW_OFFSET_Y + 6;

  const canvas = document.createElement('canvas');
  const measureCtx = canvas.getContext('2d');
  const measuredContentWidth = measureContentWidth(measureCtx, safeSender, displayLines);
  const canvasWidth = Math.ceil(
    Math.max(
      MIN_CANVAS_WIDTH,
      Math.min(MAX_CANVAS_WIDTH, measuredContentWidth + PADDING_X * 2 + MARGIN_X * 2)
    )
  );

  canvas.width = canvasWidth;
  canvas.height = totalHeight;

  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvasWidth, totalHeight);

    const cardX = MARGIN_X;
    const cardY = MARGIN_TOP;
    const cardW = canvasWidth - MARGIN_X * 2;
    const cardH = bodyHeight;

    // 1. Subtle architectural offset shadow (no neon glow)
    traceRoundedBubble(
      ctx,
      cardX,
      cardY + SHADOW_OFFSET_Y,
      cardW,
      cardH,
      CORNER_RADIUS,
      TAIL_HEIGHT
    );
    ctx.fillStyle = BUBBLE_THEME.shadow;
    ctx.fill();

    // 2. Main pure-white editorial card fill
    traceRoundedBubble(ctx, cardX, cardY, cardW, cardH, CORNER_RADIUS, TAIL_HEIGHT);
    ctx.fillStyle = BUBBLE_THEME.surface;
    ctx.fill();

    // 3. Warm gallery cream header strip clipped cleanly to the rounded card shape
    if (
      typeof ctx.save === 'function' &&
      typeof ctx.restore === 'function' &&
      typeof ctx.clip === 'function' &&
      typeof ctx.fillRect === 'function'
    ) {
      ctx.save();
      traceRoundedBubble(ctx, cardX, cardY, cardW, cardH, CORNER_RADIUS, TAIL_HEIGHT);
      ctx.clip();
      ctx.fillStyle = BUBBLE_THEME.headerBg;
      ctx.fillRect(cardX, cardY, cardW, HEADER_BAND_HEIGHT);
      ctx.fillStyle = BUBBLE_THEME.divider;
      ctx.fillRect(cardX, cardY + HEADER_BAND_HEIGHT - 2, cardW, 2);
      ctx.restore();
    }

    // 4. Crisp ink border around bubble & speech tail
    traceRoundedBubble(ctx, cardX, cardY, cardW, cardH, CORNER_RADIUS, TAIL_HEIGHT);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = BUBBLE_THEME.border;
    ctx.stroke();

    // 5. Header accent indicator dot (lime-volt #DAED39 with ink ring)
    const contentLeft = cardX + PADDING_X;
    let senderTextX = contentLeft;
    if (typeof ctx.arc === 'function') {
      const dotCx = contentLeft + HEADER_DOT_RADIUS;
      const dotCy = cardY + HEADER_BAND_HEIGHT / 2;
      ctx.beginPath();
      ctx.arc(dotCx, dotCy, HEADER_DOT_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = BUBBLE_THEME.accent;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = BUBBLE_THEME.border;
      ctx.stroke();
      senderTextX = contentLeft + HEADER_DOT_RADIUS * 2 + HEADER_DOT_GAP;
    }

    // 6. Sender name (plain fillText only — zero HTML injection)
    ctx.font = SENDER_FONT;
    ctx.fillStyle = BUBBLE_THEME.senderInk;
    ctx.textBaseline = 'top';
    ctx.fillText(safeSender, senderTextX, cardY + 12);

    // 7. Body lines
    ctx.font = BODY_FONT;
    ctx.fillStyle = BUBBLE_THEME.bodyInk;
    const bodyStartY = cardY + HEADER_BAND_HEIGHT + BODY_TOP_GAP;
    for (let i = 0; i < displayLines.length; i++) {
      ctx.fillText(displayLines[i], contentLeft, bodyStartY + i * LINE_HEIGHT);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  if ('SRGBColorSpace' in THREE) {
    texture.colorSpace = THREE.SRGBColorSpace;
  }
  texture.needsUpdate = true;

  return {
    texture,
    aspect: canvasWidth / totalHeight,
    width: canvasWidth,
    height: totalHeight,
  };
}

export function disposeBubbleResources(
  resources: BubbleDisposableResources | null | undefined
): void {
  if (!resources) {
    return;
  }
  const disposedTextures = new Set<THREE.Texture>();
  if (resources.material) {
    disposeMaterial(resources.material, disposedTextures);
  }
  if (resources.texture && !disposedTextures.has(resources.texture)) {
    disposeTexture(resources.texture);
  }
}

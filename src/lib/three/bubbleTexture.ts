import * as THREE from 'three';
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
}

export interface BubbleDisposableResources {
  texture?: THREE.Texture | null;
  material?: THREE.SpriteMaterial | null;
}

const DEFAULT_MAX_CHARS_PER_LINE = 24;
const CANVAS_WIDTH = 512;
const PADDING_X = 28;
const PADDING_TOP = 24;
const HEADER_HEIGHT = 28;
const LINE_HEIGHT = 36;
const PADDING_BOTTOM = 28;
const TAIL_HEIGHT = 18;
const CORNER_RADIUS = 20;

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

function drawRoundedBubble(
  ctx: CanvasRenderingContext2D,
  width: number,
  bodyHeight: number,
  radius: number,
  tailHeight: number
): void {
  const x = 6;
  const y = 6;
  const w = width - 12;
  const h = bodyHeight - 6;
  const r = Math.min(radius, w / 2, h / 2);
  const centerX = width / 2;

  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(centerX + 14, y + h);
  ctx.lineTo(centerX, y + h + tailHeight);
  ctx.lineTo(centerX - 14, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function createBubbleCanvasTexture(
  senderName: string,
  text: string
): BubbleCanvasTextureResult {
  const safeSender = sanitizeNickname(senderName, 'Tamu');
  const lines = wrapBubbleLines(text, DEFAULT_MAX_CHARS_PER_LINE);
  const displayLines = lines.length > 0 ? lines : ['...'];

  const bodyHeight =
    PADDING_TOP +
    HEADER_HEIGHT +
    displayLines.length * LINE_HEIGHT +
    PADDING_BOTTOM;
  const totalHeight = bodyHeight + TAIL_HEIGHT + 8;

  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_WIDTH;
  canvas.height = totalHeight;

  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, CANVAS_WIDTH, totalHeight);

    drawRoundedBubble(ctx, CANVAS_WIDTH, bodyHeight, CORNER_RADIUS, TAIL_HEIGHT);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.stroke();

    // Header: sender name (plain fillText only — zero HTML injection)
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#38bdf8';
    ctx.textBaseline = 'top';
    ctx.fillText(safeSender, PADDING_X, PADDING_TOP);

    // Body lines
    ctx.font = '500 26px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#f8fafc';
    for (let i = 0; i < displayLines.length; i++) {
      ctx.fillText(
        displayLines[i],
        PADDING_X,
        PADDING_TOP + HEADER_HEIGHT + i * LINE_HEIGHT
      );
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
    aspect: CANVAS_WIDTH / totalHeight,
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

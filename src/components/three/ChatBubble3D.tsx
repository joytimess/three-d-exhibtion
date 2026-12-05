'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { BUBBLE_TTL_MS } from '@/lib/multiplayer/protocol';
import {
  createBubbleCanvasTexture,
  disposeBubbleResources,
} from '@/lib/three/bubbleTexture';
import type { ActiveBubble } from '@/stores/multiplayerStore';

export interface ChatBubble3DProps {
  senderName: string;
  bubble: ActiveBubble | null;
  onExpired: () => void;
}

interface ActiveSpriteResource {
  bubbleId: string;
  material: THREE.SpriteMaterial;
  width: number;
  height: number;
}

const BUBBLE_PIXELS_PER_METER = 310;
const BUBBLE_MIN_WORLD_HEIGHT = 0.44;
const BUBBLE_MAX_WORLD_HEIGHT = 0.86;
const BUBBLE_MAX_WORLD_WIDTH = 2.1;

export function ChatBubble3D({
  senderName,
  bubble,
  onExpired,
}: ChatBubble3DProps): React.JSX.Element | null {
  const [resource, setResource] = useState<ActiveSpriteResource | null>(null);
  const onExpiredRef = useRef(onExpired);
  onExpiredRef.current = onExpired;

  const bubbleId = bubble?.id ?? null;
  const bubbleText = bubble?.text ?? null;
  const bubbleExpiresAt = bubble?.expiresAt ?? null;

  useEffect(() => {
    if (!bubbleId || !bubbleText) {
      setResource(null);
      return;
    }

    const { texture, aspect, height: pixelHeight } = createBubbleCanvasTexture(
      senderName,
      bubbleText
    );
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      depthTest: true,
    });

    let isDisposed = false;
    const disposeCurrent = () => {
      if (isDisposed) {
        return;
      }
      isDisposed = true;
      disposeBubbleResources({ texture, material });
    };

    // Preserve exact 1:1 canvas aspect ratio so text never stretches or squishes.
    let height = Math.min(
      BUBBLE_MAX_WORLD_HEIGHT,
      Math.max(BUBBLE_MIN_WORLD_HEIGHT, pixelHeight / BUBBLE_PIXELS_PER_METER)
    );
    let width = height * aspect;
    if (width > BUBBLE_MAX_WORLD_WIDTH) {
      width = BUBBLE_MAX_WORLD_WIDTH;
      height = width / aspect;
    }

    setResource({
      bubbleId,
      material,
      width,
      height,
    });

    const rawRemaining =
      typeof bubbleExpiresAt === 'number' && Number.isFinite(bubbleExpiresAt)
        ? bubbleExpiresAt - Date.now()
        : BUBBLE_TTL_MS;
    const delayMs = Math.max(0, Math.min(BUBBLE_TTL_MS, rawRemaining));

    const timer = setTimeout(() => {
      disposeCurrent();
      setResource(null);
      onExpiredRef.current();
    }, delayMs);

    return () => {
      clearTimeout(timer);
      disposeCurrent();
    };
  }, [bubbleId, bubbleText, bubbleExpiresAt, senderName]);

  if (!resource) {
    return null;
  }

  return (
    <sprite
      name={`ChatBubble_${resource.bubbleId}`}
      material={resource.material}
      scale={[resource.width, resource.height, 1]}
      dispose={null}
    />
  );
}

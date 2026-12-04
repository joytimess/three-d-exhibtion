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

const BUBBLE_WORLD_HEIGHT = 0.68;
const BUBBLE_MAX_WORLD_WIDTH = 2.6;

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

    const { texture, aspect } = createBubbleCanvasTexture(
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

    const width = Math.min(
      BUBBLE_MAX_WORLD_WIDTH,
      Math.max(0.9, BUBBLE_WORLD_HEIGHT * aspect)
    );

    setResource({
      bubbleId,
      material,
      width,
      height: BUBBLE_WORLD_HEIGHT,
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

'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { isWebGL2Supported } from '@/components/three/SceneCanvas';
import type { AvatarPresetId } from '@/lib/multiplayer/avatarPresets';
import { DEFAULT_AVATAR_PRESET_ID } from '@/lib/multiplayer/avatarPresets';
import { markOnboardingCompleted } from '@/lib/onboarding/storage';
import {
  clampProgress,
  getStage,
  stageCardOpacity,
  type OnboardingMode,
  type OnboardingStage,
} from '@/lib/onboarding/stages';
import { enterExperience } from '@/lib/vr/enterExperience';
import { OnboardingStageCards } from './OnboardingStageCards';

const CurtainScene = dynamic(() => import('./three/CurtainScene'), {
  ssr: false,
});

export interface CurtainOnboardingResult {
  mode: OnboardingMode;
  avatarPreset: AvatarPresetId;
}

export interface CurtainOnboardingProps {
  onFinish(result: CurtainOnboardingResult): void;
  onSkip(): void;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function CurtainOnboarding({
  onFinish,
  onSkip,
}: CurtainOnboardingProps): React.JSX.Element {
  const rootRef = useRef<HTMLDivElement>(null);
  const cardWrapRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);
  const selectedModeRef = useRef<OnboardingMode | null>(null);

  const [stage, setStage] = useState<OnboardingStage>(0);
  const [selectedMode, setSelectedMode] = useState<OnboardingMode | null>(null);
  const [avatarPreset, setAvatarPreset] = useState<AvatarPresetId>(
    DEFAULT_AVATAR_PRESET_ID
  );
  const [isStarting, setIsStarting] = useState(false);
  const [use3d] = useState(() => isWebGL2Supported() && !prefersReducedMotion());

  selectedModeRef.current = selectedMode;

  const handleScroll = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const range = root.scrollHeight - root.clientHeight;
    const raw = range > 0 ? root.scrollTop / range : 0;
    const clamped = clampProgress(raw, selectedModeRef.current);
    if (raw > clamped) {
      // Covers wheel, touch fling, scrollbar drag, PageDown, Space and End.
      root.scrollTop = clamped * range;
    }
    progressRef.current = clamped;
    const nextStage = getStage(clamped);
    setStage((prev) => (prev === nextStage ? prev : nextStage));
    if (cardWrapRef.current) {
      // Stage 02 sits at the mode lock edge: never fade it out there, or the
      // radios would dim exactly where the visitor is held until they choose.
      const opacity =
        nextStage === 2
          ? Math.min(1, stageCardOpacity(2, Math.min(clamped, 0.7)))
          : stageCardOpacity(nextStage, clamped);
      cardWrapRef.current.style.opacity = String(Math.max(0.001, opacity));
    }
  }, []);

  const skip = useCallback(() => {
    markOnboardingCompleted();
    onSkip();
  }, [onSkip]);

  useEffect(() => {
    const root = rootRef.current;
    root?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        skip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [skip]);

  const handleStart = () => {
    if (selectedMode === null || isStarting) return;
    const mode = selectedMode;
    markOnboardingCompleted();
    setIsStarting(true);
    // Called synchronously from the click so iOS keeps user activation for VR.
    const entering = enterExperience(mode, {
      nickname: 'Tamu',
      avatarPreset,
    });
    void entering
      .then((enteredMode) => onFinish({ mode: enteredMode, avatarPreset }))
      .catch(() => onFinish({ mode: 'non-vr', avatarPreset }));
  };

  const background = useMemo(
    () =>
      use3d ? (
        <div className="absolute inset-0">
          <CurtainScene progressRef={progressRef} />
        </div>
      ) : null,
    [use3d]
  );

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="Panduan pembukaan museum"
      tabIndex={-1}
      data-testid="onboarding-root"
      data-stage={stage}
      onScroll={handleScroll}
      className="fixed inset-0 z-50 h-[100dvh] overflow-y-auto overscroll-contain bg-ink outline-none"
    >
      <div className="h-[400dvh]" aria-hidden="true" />
      <div className="sticky top-0 -mt-[400dvh] h-[100dvh] overflow-hidden">
        {background}
        <div
          ref={cardWrapRef}
          className="relative flex h-full items-center justify-center px-4"
        >
          <OnboardingStageCards
            stage={stage}
            selectedMode={selectedMode}
            avatarPreset={avatarPreset}
            isStarting={isStarting}
            onSelectMode={setSelectedMode}
            onSelectAvatar={setAvatarPreset}
            onStart={handleStart}
          />
        </div>
        <button
          type="button"
          onClick={skip}
          className="absolute right-4 top-4 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Lewati
        </button>
      </div>
    </div>
  );
}

export default CurtainOnboarding;

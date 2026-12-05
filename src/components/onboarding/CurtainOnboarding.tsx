'use client';

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import dynamic from 'next/dynamic';
import { isWebGL2Supported } from '@/components/three/SceneCanvas';
import type { AvatarPresetId } from '@/lib/multiplayer/avatarPresets';
import { DEFAULT_AVATAR_PRESET_ID } from '@/lib/multiplayer/avatarPresets';
import { markOnboardingCompleted } from '@/lib/onboarding/storage';
import {
  clampProgress,
  getStage,
  STAGE_SCROLL_TARGETS,
  zoomLayerStyle,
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

const STAGES: readonly OnboardingStage[] = [0, 1, 2, 3];
const INTERACTIVE_OPACITY = 0.55;
const HIDDEN_OPACITY = 0.01;

const STAGE_META: Record<OnboardingStage, { code: string; name: string; rail: string }> = {
  0: { code: '00 / 03', name: 'Buka tirai 3D', rail: 'Tahap 00: Buka Tirai' },
  1: { code: '01 / 03', name: 'Sambutan pameran', rail: 'Tahap 01: Sambutan' },
  2: { code: '02 / 03', name: 'Mode eksplorasi', rail: 'Tahap 02: Mode Eksplorasi' },
  3: { code: '03 / 03', name: 'Karakter & mulai tur', rail: 'Tahap 03: Karakter & Mulai Tur' },
};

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
  const layerRefs = useRef<Array<HTMLDivElement | null>>([null, null, null, null]);
  const progressLineRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);
  const selectedModeRef = useRef<OnboardingMode | null>(null);

  const [stage, setStage] = useState<OnboardingStage>(0);
  const [selectedMode, setSelectedMode] = useState<OnboardingMode | null>(null);
  const [nudge, setNudge] = useState(false);
  const [avatarPreset, setAvatarPreset] = useState<AvatarPresetId>(
    DEFAULT_AVATAR_PRESET_ID
  );
  const [isStarting, setIsStarting] = useState(false);
  const [use3d] = useState(() => isWebGL2Supported() && !prefersReducedMotion());

  selectedModeRef.current = selectedMode;

  /** Imperative per-scroll paint: zoom layers + progress line (no React render). */
  const paint = useCallback((progress: number) => {
    STAGES.forEach((s) => {
      const el = layerRefs.current[s];
      if (!el) return;
      const { opacity, scale } = zoomLayerStyle(s, progress);
      el.style.opacity = opacity.toFixed(3);
      el.style.transform = `scale(${scale.toFixed(4)})`;
      el.hidden = opacity < HIDDEN_OPACITY;
      el.toggleAttribute('inert', opacity <= INTERACTIVE_OPACITY);
    });
    if (progressLineRef.current) {
      progressLineRef.current.style.width = `${Number(
        Math.max(4, progress * 100).toFixed(1)
      )}%`;
    }
  }, []);

  useLayoutEffect(() => {
    paint(0);
  }, [paint]);

  const handleScroll = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    const range = root.scrollHeight - root.clientHeight;
    const raw = range > 0 ? root.scrollTop / range : 0;
    const clamped = clampProgress(raw, selectedModeRef.current);
    if (raw > clamped) {
      // Covers wheel, touch fling, scrollbar drag, PageDown, Space and End.
      root.scrollTop = clamped * range;
      setNudge(true);
    }
    progressRef.current = clamped;
    setStage((prev) => {
      const next = getStage(clamped);
      return prev === next ? prev : next;
    });
    paint(clamped);
  }, [paint]);

  const jumpToStage = useCallback((target: OnboardingStage) => {
    let idx = target;
    if (idx >= 3 && selectedModeRef.current === null) {
      setNudge(true);
      idx = 2;
    }
    const root = rootRef.current;
    if (!root || typeof root.scrollTo !== 'function') return;
    const range = root.scrollHeight - root.clientHeight;
    root.scrollTo({
      top: STAGE_SCROLL_TARGETS[idx] * range,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  }, []);

  const selectMode = useCallback((mode: OnboardingMode) => {
    selectedModeRef.current = mode;
    setSelectedMode(mode);
    setNudge(false);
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

  const meta = STAGE_META[stage];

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
      <div className="h-[460dvh]" aria-hidden="true" />
      <div className="sticky top-0 -mt-[460dvh] h-[100dvh] overflow-hidden">
        {background}

        {STAGES.map((s) => (
          <div
            key={s}
            ref={(el) => {
              layerRefs.current[s] = el;
            }}
            data-testid={`stage-layer-${s}`}
            className="absolute inset-0 flex items-center justify-center px-5 pb-8 pt-[4.5rem] will-change-transform"
          >
            <div className="flex w-full justify-center pr-7 sm:pr-10">
              <OnboardingStageCards
                stage={s}
                selectedMode={selectedMode}
                avatarPreset={avatarPreset}
                isStarting={isStarting}
                nudge={nudge}
                onSelectMode={selectMode}
                onSelectAvatar={setAvatarPreset}
                onJump={jumpToStage}
                onStart={handleStart}
              />
            </div>
          </div>
        ))}

        <header className="absolute inset-x-0 top-0 z-10 border-b border-line bg-canvas/90 backdrop-blur-[10px]">
          <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between gap-3 px-4 sm:px-8">
            <div className="flex items-center gap-2.5">
              <span className="rounded bg-accent px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-ink">
                EXHIBITION 2026
              </span>
              <span data-testid="onboarding-step-code" className="font-mono text-xs font-bold text-ink">
                {meta.code}
              </span>
              <span
                data-testid="onboarding-step-name"
                className="hidden font-mono text-[11px] uppercase text-ink-soft sm:inline"
              >
                · {meta.name}
              </span>
            </div>
            <button
              type="button"
              onClick={skip}
              className="min-h-9 rounded-lg border border-line bg-surface px-3.5 py-1 font-mono text-xs font-bold text-ink transition hover:border-ink hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info"
            >
              Lewati <span aria-hidden="true">(Esc)</span>
            </button>
          </div>
          <div className="h-[3px] w-full bg-line/60">
            <div
              ref={progressLineRef}
              data-testid="onboarding-progress"
              className="h-full bg-ink"
              style={{ width: '4%' }}
            />
          </div>
        </header>

        <nav
          aria-label="Tahap onboarding 3D"
          className="absolute right-3 top-1/2 z-10 flex -translate-y-1/2 flex-col items-center gap-0.5 rounded-full border border-line bg-canvas/90 px-1 py-2 backdrop-blur-[10px] sm:right-6"
        >
          {STAGES.map((s) => (
            <button
              key={s}
              type="button"
              aria-label={STAGE_META[s].rail}
              aria-current={s === stage ? 'step' : undefined}
              onClick={() => jumpToStage(s)}
              className="group flex h-8 w-6 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info"
            >
              <span
                aria-hidden="true"
                className={`block w-2 rounded-full transition-[height,background-color] motion-reduce:transition-none ${
                  s === stage ? 'h-7 bg-ink' : 'h-2.5 bg-line group-hover:bg-ink-soft'
                }`}
              />
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}

export default CurtainOnboarding;

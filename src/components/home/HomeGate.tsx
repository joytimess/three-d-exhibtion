'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import {
  clearOnboarding,
  hasCompletedOnboarding,
  shouldShowOnboarding,
} from '@/lib/onboarding/storage';

const CurtainOnboarding = dynamic(
  () =>
    import('@/components/onboarding/CurtainOnboarding').then(
      (m) => m.CurtainOnboarding
    ),
  { ssr: false }
);

interface HomeGateContextValue {
  replay(): void;
}

const HomeGateContext = createContext<HomeGateContextValue | null>(null);

export interface HomeGateProps {
  children?: React.ReactNode;
}

/**
 * Client gate for the first-visit onboarding. Renders nothing extra before mount
 * (no hydration mismatch, no flash of Home under the curtain).
 */
export function HomeGate({ children }: HomeGateProps): React.JSX.Element {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('replay') === '1') {
      clearOnboarding();
      setOpen(true);
      return;
    }
    const completed = hasCompletedOnboarding();
    setOpen(
      shouldShowOnboarding(
        window.location.pathname,
        window.location.search,
        completed
      )
    );
  }, []);

  const replay = useCallback(() => {
    clearOnboarding();
    setOpen(true);
  }, []);

  const value = useMemo(() => ({ replay }), [replay]);

  return (
    <HomeGateContext.Provider value={value}>
      {children}
      {open && (
        <CurtainOnboarding
          onFinish={() => {
            setOpen(false);
            router.push('/exhibition');
          }}
          onSkip={() => setOpen(false)}
        />
      )}
    </HomeGateContext.Provider>
  );
}

export function ReplayOnboardingButton({
  className = '',
}: {
  className?: string;
}): React.JSX.Element {
  const ctx = useContext(HomeGateContext);
  return (
    <button
      type="button"
      onClick={() => ctx?.replay()}
      className={className}
    >
      Putar Ulang Panduan
    </button>
  );
}

export const ONBOARDING_STORAGE_KEY = 'exhibition_onboarding_v1';
export const ONBOARDING_COMPLETED = 'completed';

function resolveStorage(storage?: Storage | null): Storage | null {
  if (storage) {
    return storage;
  }
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function hasCompletedOnboarding(storage?: Storage | null): boolean {
  try {
    const target = resolveStorage(storage);
    return target?.getItem(ONBOARDING_STORAGE_KEY) === ONBOARDING_COMPLETED;
  } catch {
    return false;
  }
}

export function markOnboardingCompleted(storage?: Storage | null): void {
  try {
    resolveStorage(storage)?.setItem(
      ONBOARDING_STORAGE_KEY,
      ONBOARDING_COMPLETED
    );
  } catch {
    // Storage blocked (Safari private mode, etc.): onboarding simply shows again.
  }
}

export function clearOnboarding(storage?: Storage | null): void {
  try {
    resolveStorage(storage)?.removeItem(ONBOARDING_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/** Onboarding is a Home-only first-visit experience. */
export function shouldShowOnboarding(
  pathname: string,
  _search: string,
  completed: boolean
): boolean {
  return !completed && pathname === '/';
}

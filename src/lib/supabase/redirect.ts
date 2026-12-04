const DEFAULT_REDIRECT = '/exhibition';

export function getSafeRedirectPath(rawNext: string | null): string {
  if (!rawNext || !rawNext.startsWith('/') || rawNext.startsWith('//') || rawNext.includes('\\')) {
    return DEFAULT_REDIRECT;
  }

  try {
    const parsed = new URL(rawNext, 'http://localhost');
    if (parsed.origin !== 'http://localhost') {
      return DEFAULT_REDIRECT;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return DEFAULT_REDIRECT;
  }
}

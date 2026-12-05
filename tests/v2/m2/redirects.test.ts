import { describe, it, expect } from 'vitest';
import { getSafeRedirectPath } from '@/lib/supabase/redirect';
import nextConfig from '../../../next.config';

describe('safe redirects and /admin/curation redirect', () => {
  it('uses custom fallback when rawNext is null or unsafe', () => {
    expect(getSafeRedirectPath(null, '/dashboard')).toBe('/dashboard');
    expect(getSafeRedirectPath('//evil.com', '/dashboard')).toBe('/dashboard');
    expect(getSafeRedirectPath('https://evil.com', '/dashboard')).toBe('/dashboard');
    expect(getSafeRedirectPath('/dashboard/upload', '/dashboard')).toBe('/dashboard/upload');
  });

  it('keeps /exhibition as default fallback', () => {
    expect(getSafeRedirectPath(null)).toBe('/exhibition');
  });

  it('redirects /admin/curation and /admin/:path* to /dashboard', async () => {
    const rules = await nextConfig.redirects!();
    expect(rules).toEqual(
      expect.arrayContaining([
        { source: '/admin/curation', destination: '/dashboard', permanent: false },
        { source: '/admin/:path*', destination: '/dashboard', permanent: false },
      ])
    );
  });
});

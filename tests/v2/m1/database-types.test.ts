import { describe, it, expect } from 'vitest';
import { PRE_CINEMA_CATEGORIES } from '@/lib/constants/categories';
import { MAX_EXHIBITION_SLOTS } from '@/lib/constants/exhibition';
import type { BoothStatus, UserRole } from '@/types/database';

describe('v2 database types and category constants', () => {
  it('category constants match spec order and slugs', () => {
    expect(PRE_CINEMA_CATEGORIES.map((c) => c.name)).toEqual([
      'Thaumatrope',
      'Zoetrope',
      'Flipbook / Kineograph',
      'Praxinoscope',
      'Zoopraxiscope',
      'Phenakistoscope',
    ]);
    expect(PRE_CINEMA_CATEGORIES.map((c) => c.slug)).toEqual([
      'thaumatrope',
      'zoetrope',
      'flipbook-kineograph',
      'praxinoscope',
      'zoopraxiscope',
      'phenakistoscope',
    ]);
    expect(PRE_CINEMA_CATEGORIES.map((c) => c.sort_order)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(MAX_EXHIBITION_SLOTS).toBe(32);
  });

  it('status union is draft|published and role union is admin', () => {
    const statuses: BoothStatus[] = ['draft', 'published'];
    const roles: UserRole[] = ['admin'];
    // @ts-expect-error legacy status removed
    const badStatus: BoothStatus = 'approved';
    // @ts-expect-error legacy role removed
    const badRole: UserRole = 'exhibitor';
    expect(statuses).toHaveLength(2);
    expect(roles).toHaveLength(1);
    void badStatus;
    void badRole;
  });
});

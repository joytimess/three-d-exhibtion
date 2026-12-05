import type { CategorySlug } from '@/types/database';

export interface PreCinemaCategorySeed {
  slug: CategorySlug;
  name: string;
  sort_order: number;
}

export const PRE_CINEMA_CATEGORIES: readonly PreCinemaCategorySeed[] = [
  { slug: 'thaumatrope', name: 'Thaumatrope', sort_order: 1 },
  { slug: 'zoetrope', name: 'Zoetrope', sort_order: 2 },
  { slug: 'flipbook-kineograph', name: 'Flipbook / Kineograph', sort_order: 3 },
  { slug: 'praxinoscope', name: 'Praxinoscope', sort_order: 4 },
  { slug: 'zoopraxiscope', name: 'Zoopraxiscope', sort_order: 5 },
  { slug: 'phenakistoscope', name: 'Phenakistoscope', sort_order: 6 },
] as const;

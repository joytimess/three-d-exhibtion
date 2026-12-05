import { HERO_MODEL_URL } from '@/lib/constants/exhibition';
import type { InspectIntent } from '@/components/three/NonVrControls';
import type { CameraPose, ExhibitionState } from '@/stores/exhibitionStore';
import type { BoothWithCategory } from '@/types/database';

export const HERO_EXHIBIT_ID = 'hero-joseph-plateau';

/** The Joseph Plateau statue in Hall Utama, shown in the same inspect modal as booths. */
export const HERO_EXHIBIT_BOOTH: BoothWithCategory = {
  id: HERO_EXHIBIT_ID,
  owner_id: null,
  title: 'Joseph Plateau (1801–1883)',
  description:
    'Fisikawan Belgia, penemu phenakistoscope (1832) — perangkat animasi awal yang memanfaatkan persistensi penglihatan.',
  model_url: HERO_MODEL_URL,
  poster_url: '',
  interaction_type: 'static',
  spin_axis: null,
  default_rpm: 0,
  max_rpm: 0,
  status: 'published',
  rejection_reason: null,
  slot_index: -1,
  category: null,
  category_id: '',
  created_at: '1970-01-01T00:00:00.000Z',
  updated_at: '1970-01-01T00:00:00.000Z',
} as BoothWithCategory;

/** The hero resolves before the booth list, so a booth can never shadow it. */
export function resolveInspectableBooth(
  id: string | null,
  booths: readonly BoothWithCategory[]
): BoothWithCategory | null {
  if (!id) {
    return null;
  }
  if (id === HERO_EXHIBIT_ID) {
    return HERO_EXHIBIT_BOOTH;
  }
  return booths.find((booth) => booth.id === id) ?? null;
}

/** Sends a tap on a booth, its poster, or the hero to the matching inspect modal. */
export function routeInspectIntent(
  intent: InspectIntent,
  pose: CameraPose,
  store: Pick<ExhibitionState, 'openPoster' | 'openInspect3D' | 'openHeroInspect'>
): void {
  if (intent.kind === 'hero') {
    store.openHeroInspect(pose);
    return;
  }
  if (intent.target === 'poster') {
    store.openPoster(intent.boothId, pose);
    return;
  }
  store.openInspect3D(intent.boothId, pose);
}

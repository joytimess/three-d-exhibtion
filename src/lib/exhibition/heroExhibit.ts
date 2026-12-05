import { HERO_MODEL_URL } from '@/lib/constants/exhibition';
import type { InspectIntent } from '@/components/three/NonVrControls';
import type { CameraPose, ExhibitionState } from '@/stores/exhibitionStore';
import type { BoothWithCategory } from '@/types/database';

export const HERO_EXHIBIT_ID = 'hero-joseph-plateau';

export interface HeroPrincipleItem {
  label: string;
  title: string;
  detail: string;
}

export interface JosephPlateauProfile {
  fullName: string;
  lifespan: string;
  origin: string;
  role: string;
  landmarkInvention: string;
  inventionYear: string;
  corePrinciple: string;
  proximitySummary: string;
  biography: string;
  conventionalAnimationRole: string;
  principles: readonly HeroPrincipleItem[];
  legacyTimeline: readonly { year: string; device: string; creator: string }[];
}

export const JOSEPH_PLATEAU_PROFILE: JosephPlateauProfile = {
  fullName: 'Joseph Antoine Ferdinand Plateau',
  lifespan: '14 Oktober 1801 – 15 September 1883',
  origin: 'Brussel & Ghent, Belgia',
  role: 'Fisikawan, Matematikawan & Pencetus Perangkat Animasi Konvensional',
  landmarkInvention: 'Phenakistoscope (Phenakistiscope)',
  inventionYear: '1832',
  corePrinciple: 'Persistensi Penglihatan (Persistence of Vision)',
  proximitySummary:
    'Fisikawan Belgia pencetus Phenakistoscope (1832) — perangkat pertama yang berhasil menciptakan ilusi gambar bergerak secara mulus melalui prinsip persistensi penglihatan dan fondasi animasi konvensional bingkai-demi-bingkai.',
  biography:
    'Joseph Antoine Ferdinand Plateau (1801–1883) adalah fisikawan dan matematikawan asal Belgia peraih gelar doktor dari Universitas Liège sekaligus profesor di Universitas Ghent. Fokus utamanya pada optika fisiologis — cara retina menangkap dan menahan kesan cahaya — membawa terobosan besar bagi kelahiran gambar bergerak. Demi meneliti efek bayangan sisa (afterimage) pada 1829, ia menatap langsung matahari siang selama 20 detik yang berujung pada kebutaan permanen pada 1842. Meski demikian, ia tetap terus berkarya di bidang sains, termasuk merumuskan Hukum Plateau pada fisika lapisan sabun, hingga akhir hayatnya.',
  conventionalAnimationRole:
    'Pada 1832, Plateau memperkenalkan Phenakistoscope (dari bahasa Yunani yang berarti "menipu penglihatan") secara bersamaan dan independen dengan stroboscope karya Simon von Stampfer. Perangkat ini menjadi tonggak pencetus animasi konvensional modern: untuk pertama kalinya rangkaian gambar tangan yang digambar bertahap berhasil diputar menjadi animasi berulang yang hidup, bukan sekadar foto statis.',
  principles: [
    {
      label: '01 · OPTIKA RETINA',
      title: 'Persistensi Penglihatan (1/15 – 1/25 detik)',
      detail:
        'Plateau mengukur bahwa citra cahaya bertahan sejenak di retina setelah stimulus hilang. Bila gambar yang sedikit berbeda berganti dalam jeda tersebut, otak menggabungkannya menjadi gerak kontinu.',
    },
    {
      label: '02 · FRAME-BY-FRAME',
      title: 'Rangkaian Gambar Fase Gerak Bertahap',
      detail:
        'Cakram Phenakistoscope memuat urutan ilustrasi manual yang menunjukkan perubahan posisi sedikit demi sedikit secara melingkar — cikal bakal langsung metode animasi konvensional gambar-demi-gambar.',
    },
    {
      label: '03 · SHUTTER MEKANIS',
      title: 'Celah Radial Pencegah Motion Blur',
      detail:
        'Saat cakram diputar menghadap cermin dan diamati lewat celah-celah sempit di tepinya, celah bertindak sebagai rana (shutter) yang memisahkan tiap bingkai agar tidak mengabur — prinsip dasar proyektor film.',
    },
    {
      label: '04 · PENGARUH PRA-SINEMA',
      title: 'Fondasi Animasi Tradisional & Sinema',
      detail:
        'Mekanisme cakram celah Plateau memicu gelombang perangkat optik abad ke-19 dan menetapkan prinsip kecepatan bingkai (frame rate) yang masih dipakai pada animasi 2D, 3D, dan film modern.',
    },
  ],
  legacyTimeline: [
    { year: '1832', device: 'Phenakistoscope', creator: 'Joseph Plateau' },
    { year: '1834', device: 'Zoetrope', creator: 'William George Horner' },
    { year: '1877', device: 'Praxinoscope', creator: 'Émile Reynaud' },
    { year: '1879', device: 'Zoopraxiscope', creator: 'Eadweard Muybridge' },
  ],
};

/** The Joseph Plateau statue in Hall Utama, shown in the same inspect modal as booths. */
export const HERO_EXHIBIT_BOOTH: BoothWithCategory = {
  id: HERO_EXHIBIT_ID,
  owner_id: null,
  title: 'Joseph Plateau (1801–1883)',
  description: `${JOSEPH_PLATEAU_PROFILE.biography}\n\n${JOSEPH_PLATEAU_PROFILE.conventionalAnimationRole}`,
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

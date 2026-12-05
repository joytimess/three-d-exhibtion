import { MAX_EXHIBITION_SLOTS } from '@/lib/constants/exhibition';
import { sanitizePlainText } from '@/lib/validation/upload';
import type { BoothStatus, InteractionType, SpinAxis } from '@/types/database';

export type BoothField =
  | 'title'
  | 'description'
  | 'category_id'
  | 'slot_index'
  | 'interaction_type'
  | 'spin_axis'
  | 'default_rpm'
  | 'max_rpm'
  | 'status'
  | 'model_path'
  | 'poster_path';

export interface BoothPayload {
  title: string;
  description: string;
  category_id: string;
  slot_index: number;
  interaction_type: InteractionType;
  spin_axis: SpinAxis | null;
  default_rpm: number;
  max_rpm: number;
  status: BoothStatus;
  model_path: string;
  poster_path: string;
}

export type BoothValidation =
  | { ok: true; value: BoothPayload }
  | { ok: false; errors: Partial<Record<BoothField, string>> };

export const MODEL_PATH_RE = /^models\/[A-Za-z0-9-]+\/[A-Za-z0-9-]+\.glb$/;
export const POSTER_PATH_RE =
  /^posters\/[A-Za-z0-9-]+\/[A-Za-z0-9-]+\.(webp|png|jpg)$/;

const INTERACTION_TYPES: ReadonlySet<string> = new Set<InteractionType>([
  'static',
  'axis_spin',
  'animation_clip',
]);
const SPIN_AXES: ReadonlySet<string> = new Set<SpinAxis>(['x', 'y', 'z']);
const BOOTH_STATUSES: ReadonlySet<string> = new Set<BoothStatus>([
  'draft',
  'published',
]);

function parseInteger(val: unknown): number | null {
  if (typeof val === 'number') {
    return Number.isInteger(val) ? val : null;
  }
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val);
    return Number.isInteger(n) ? n : null;
  }
  return null;
}

export function validateBoothPayload(
  input: unknown,
  ctx: { categoryIds: ReadonlySet<string>; mode: 'create' | 'edit' }
): BoothValidation {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return {
      ok: false,
      errors: { title: 'Data formulir tidak valid.' },
    };
  }

  const raw = input as Record<string, unknown>;
  const errors: Partial<Record<BoothField, string>> = {};

  const title =
    typeof raw.title === 'string' ? sanitizePlainText(raw.title, 120) : '';
  if (title.length < 3 || title.length > 120) {
    errors.title = 'Judul wajib diisi (3–120 karakter).';
  }

  const description =
    typeof raw.description === 'string'
      ? sanitizePlainText(raw.description, 1500)
      : '';
  if (description.length < 20 || description.length > 1500) {
    errors.description = 'Deskripsi wajib diisi (20–1500 karakter).';
  }

  const categoryId =
    typeof raw.category_id === 'string' ? raw.category_id.trim() : '';
  if (!categoryId || !ctx.categoryIds.has(categoryId)) {
    errors.category_id = 'Pilih kategori yang valid.';
  }

  const slotIndex = parseInteger(raw.slot_index);
  if (
    slotIndex === null ||
    slotIndex < 0 ||
    slotIndex >= MAX_EXHIBITION_SLOTS
  ) {
    errors.slot_index = 'Pilih slot 01–32.';
  }

  const interactionRaw =
    typeof raw.interaction_type === 'string' ? raw.interaction_type : '';
  const hasValidInteraction = INTERACTION_TYPES.has(interactionRaw);
  if (!hasValidInteraction) {
    errors.interaction_type = 'Pilih tipe interaksi.';
  }
  const interactionType = interactionRaw as InteractionType;

  let spinAxis: SpinAxis | null = null;
  if (hasValidInteraction && interactionType === 'axis_spin') {
    const axisRaw = typeof raw.spin_axis === 'string' ? raw.spin_axis : '';
    if (!SPIN_AXES.has(axisRaw)) {
      errors.spin_axis = 'Pilih sumbu putar.';
    } else {
      spinAxis = axisRaw as SpinAxis;
    }
  }

  let defaultRpm = 0;
  let maxRpm = 120;
  if (hasValidInteraction && interactionType === 'static') {
    defaultRpm = 0;
    maxRpm = 120;
  } else {
    const parsedDefault = parseInteger(raw.default_rpm);
    const parsedMax = parseInteger(raw.max_rpm);
    if (parsedDefault === null || parsedDefault < 0) {
      errors.default_rpm = 'RPM awal harus bilangan bulat minimal 0.';
    }
    if (parsedMax === null || parsedMax < 0) {
      errors.max_rpm = 'RPM maksimum harus bilangan bulat minimal 0.';
    }
    if (
      parsedDefault !== null &&
      parsedMax !== null &&
      parsedDefault >= 0 &&
      parsedMax >= 0
    ) {
      if (parsedDefault > parsedMax) {
        errors.default_rpm = 'RPM awal tidak boleh melebihi RPM maksimum.';
      } else {
        defaultRpm = parsedDefault;
        maxRpm = parsedMax;
      }
    }
  }

  const statusRaw = typeof raw.status === 'string' ? raw.status : '';
  if (!BOOTH_STATUSES.has(statusRaw)) {
    errors.status = 'Status tidak valid.';
  }

  const modelPathRaw =
    typeof raw.model_path === 'string' ? raw.model_path.trim() : '';
  if (ctx.mode === 'create') {
    if (!MODEL_PATH_RE.test(modelPathRaw)) {
      errors.model_path = 'Model .glb wajib diunggah.';
    }
  } else if (modelPathRaw !== '' && !MODEL_PATH_RE.test(modelPathRaw)) {
    errors.model_path = 'Model .glb wajib diunggah.';
  }

  const posterPathRaw =
    typeof raw.poster_path === 'string' ? raw.poster_path.trim() : '';
  if (ctx.mode === 'create') {
    if (!POSTER_PATH_RE.test(posterPathRaw)) {
      errors.poster_path = 'Poster wajib diunggah.';
    }
  } else if (posterPathRaw !== '' && !POSTER_PATH_RE.test(posterPathRaw)) {
    errors.poster_path = 'Poster wajib diunggah.';
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      title,
      description,
      category_id: categoryId,
      slot_index: slotIndex!,
      interaction_type: interactionType,
      spin_axis: spinAxis,
      default_rpm: defaultRpm,
      max_rpm: maxRpm,
      status: statusRaw as BoothStatus,
      model_path: modelPathRaw,
      poster_path: posterPathRaw,
    },
  };
}

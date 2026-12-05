import { AVATAR_MODEL_URLS } from '@/lib/constants/exhibition';
import { THEME_HEX } from '@/lib/constants/theme';

export type AvatarPresetId = 'terracotta' | 'sage' | 'charcoal';

export interface AvatarPresetSpec {
  id: AvatarPresetId;
  label: 'Terracotta' | 'Sage' | 'Charcoal';
  modelUrl: string;
  swatch: string;
}

export const DEFAULT_AVATAR_PRESET_ID: AvatarPresetId = 'terracotta';

export const AVATAR_PRESETS: readonly AvatarPresetSpec[] = [
  {
    id: 'terracotta',
    label: 'Terracotta',
    modelUrl: AVATAR_MODEL_URLS.terracotta,
    swatch: THEME_HEX.warning,
  },
  {
    id: 'sage',
    label: 'Sage',
    modelUrl: AVATAR_MODEL_URLS.sage,
    swatch: THEME_HEX.success,
  },
  {
    id: 'charcoal',
    label: 'Charcoal',
    modelUrl: AVATAR_MODEL_URLS.charcoal,
    swatch: THEME_HEX.inkSoft,
  },
] as const;

const PRESET_BY_ID: Record<AvatarPresetId, AvatarPresetSpec> = {
  terracotta: AVATAR_PRESETS[0],
  sage: AVATAR_PRESETS[1],
  charcoal: AVATAR_PRESETS[2],
};

const LEGACY_PRESET_ALIASES: Record<string, AvatarPresetId> = {
  'cyan-explorer': 'terracotta',
  cyan: 'terracotta',
  'amber-curator': 'sage',
  amber: 'sage',
  'violet-maker': 'charcoal',
  violet: 'charcoal',
  emerald: 'charcoal',
};

export function resolveAvatarPreset(
  id: string | null | undefined
): AvatarPresetSpec {
  if (typeof id === 'string') {
    const trimmed = id.trim();
    if (Object.hasOwn(PRESET_BY_ID, trimmed)) {
      return PRESET_BY_ID[trimmed as AvatarPresetId];
    }
    if (Object.hasOwn(LEGACY_PRESET_ALIASES, trimmed)) {
      return PRESET_BY_ID[LEGACY_PRESET_ALIASES[trimmed]];
    }
  }
  return PRESET_BY_ID[DEFAULT_AVATAR_PRESET_ID];
}

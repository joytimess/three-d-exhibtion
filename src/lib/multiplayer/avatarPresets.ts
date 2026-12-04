export type AvatarPresetId =
  | 'cyan-explorer'
  | 'amber-curator'
  | 'violet-maker';

export type AvatarHeadShape = 'sphere' | 'octahedron' | 'box';

export interface AvatarPresetSpec {
  id: AvatarPresetId;
  label: string;
  bodyColor: string;
  accentColor: string;
  headShape: AvatarHeadShape;
}

export const DEFAULT_AVATAR_PRESET_ID: AvatarPresetId = 'cyan-explorer';

export const AVATAR_PRESETS: readonly AvatarPresetSpec[] = [
  {
    id: 'cyan-explorer',
    label: 'Cyan Explorer',
    bodyColor: '#06b6d4',
    accentColor: '#38bdf8',
    headShape: 'sphere',
  },
  {
    id: 'amber-curator',
    label: 'Amber Curator',
    bodyColor: '#f59e0b',
    accentColor: '#fbbf24',
    headShape: 'octahedron',
  },
  {
    id: 'violet-maker',
    label: 'Violet Maker',
    bodyColor: '#8b5cf6',
    accentColor: '#a78bfa',
    headShape: 'box',
  },
] as const;

const PRESET_BY_ID: Record<AvatarPresetId, AvatarPresetSpec> = {
  'cyan-explorer': AVATAR_PRESETS[0],
  'amber-curator': AVATAR_PRESETS[1],
  'violet-maker': AVATAR_PRESETS[2],
};

const LEGACY_PRESET_ALIASES: Record<string, AvatarPresetId> = {
  cyan: 'cyan-explorer',
  amber: 'amber-curator',
  emerald: 'violet-maker',
  violet: 'violet-maker',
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

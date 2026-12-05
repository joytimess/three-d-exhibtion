export const THEME_HEX = {
  canvas: '#FFFAE7',
  surface: '#FFFFFF',
  muted: '#EFEDEA',
  line: '#DEDBC8',
  ink: '#18171F',
  inkSoft: '#2F2F32',
  accent: '#DAED39',
  accentHover: '#EDFA39',
  info: '#2498EF',
  danger: '#FF2875',
  warning: '#FEAD38',
  success: '#8CBA4D',
} as const;

export type ThemeColorKey = keyof typeof THEME_HEX;

// Design tokens — see docs/DESIGN_SYSTEM.md. Screens and components must only use these values.
//
// "Dark Glass" theme (Apple Liquid Glass inspired, dark appearance): smoky translucent materials
// with luminous edges over a deep backdrop (the child's latest photo, blurred and dimmed, when
// available), system typography, capsule controls and the iOS dark-mode blue accent.
// Token *names* are kept from the original palette so screens didn't need rewriting; their roles:
//   ivory = page base · cream = frosted fill · sand = separator · sage = soft accent tint
//   moss = accent · mossDeep = accent text/pressed · peach = warm highlight
//   ink / inkSoft / mist = primary / secondary / tertiary label (light on dark)
import { Platform, type TextStyle } from 'react-native';

export const colors = {
  ivory: '#0B0D12',
  cream: 'rgba(255, 255, 255, 0.08)',
  sand: 'rgba(255, 255, 255, 0.14)',
  sage: 'rgba(10, 132, 255, 0.24)',
  moss: '#0A84FF',
  mossDeep: '#64B0FF',
  peach: '#FF9F7A',
  ink: '#F5F5F7',
  inkSoft: '#C7C7CC',
  mist: '#8E8E93',
  danger: '#FF453A',
  white: '#FFFFFF',
  /** Glass materials */
  glass: 'rgba(255, 255, 255, 0.08)',
  glassStrong: 'rgba(36, 38, 46, 0.92)',
  glassBorder: 'rgba(255, 255, 255, 0.2)',
  glassHighlight: 'rgba(255, 255, 255, 0.1)',
  chrome: 'rgba(11, 13, 18, 0.78)',
  /** Overlays */
  backdrop: 'rgba(0, 0, 0, 0.55)',
  inkOverlay: 'rgba(0, 0, 0, 0.5)',
  peachHalo: 'rgba(10, 132, 255, 0.22)',
  transparent: 'transparent',
} as const;

export type ColorToken = keyof typeof colors;

/** System typeface everywhere (San Francisco on iOS, Roboto on Android), as on Apple platforms. */
const system = Platform.select({ ios: 'System', default: undefined });

export const fonts = {
  serif: system,
  serifMedium: system,
  serifItalic: system,
  sans: system,
  sansMedium: system,
  sansSemiBold: system,
} as const;

export const typography = {
  display: { fontFamily: system, fontWeight: '700', fontSize: 34, lineHeight: 41, letterSpacing: 0.37 },
  title1: { fontFamily: system, fontWeight: '700', fontSize: 28, lineHeight: 34, letterSpacing: 0.36 },
  title2: { fontFamily: system, fontWeight: '700', fontSize: 22, lineHeight: 28, letterSpacing: 0.35 },
  title3: { fontFamily: system, fontWeight: '600', fontSize: 17, lineHeight: 22, letterSpacing: -0.41 },
  body: { fontFamily: system, fontWeight: '400', fontSize: 17, lineHeight: 24, letterSpacing: -0.41 },
  story: { fontFamily: system, fontWeight: '400', fontSize: 18, lineHeight: 27, letterSpacing: -0.3 },
  callout: { fontFamily: system, fontWeight: '500', fontSize: 15, lineHeight: 20, letterSpacing: -0.24 },
  caption: { fontFamily: system, fontWeight: '500', fontSize: 13, lineHeight: 18, letterSpacing: -0.08 },
  overline: {
    fontFamily: system,
    fontWeight: '600',
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: -0.08,
  },
} as const satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  huge: 56,
  /** Screen gutter */
  gutter: 20,
} as const;

export const radii = {
  sm: 10,
  md: 16,
  lg: 24,
  xl: 34,
  full: 999,
} as const;

// Android `elevation` renders badly through translucent glass, so glass relies on iOS shadows only.
export const shadow = {
  soft: {
    shadowColor: '#1E2A4A',
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 24,
    elevation: 0,
  },
} as const;

export const hairline = 1;
export const minTouch = 44;

export const motion = {
  fast: 200,
  normal: 240,
  slow: 280,
} as const;

/** Cap for Dynamic Type on layout-critical labels. */
export const maxFontScale = 1.4;

export const theme = { colors, fonts, typography, spacing, radii, shadow, motion };
export type Theme = typeof theme;

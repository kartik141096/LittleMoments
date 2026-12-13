/**
 * Which glass material this device can render. Decided once at startup by validating the
 * device's capabilities — Apple's Liquid Glass is only activated when every check passes.
 *
 * - `liquid` — iOS 26+ native Liquid Glass (`expo-glass-effect`), API present and reporting available.
 * - `blur`   — real-time blurred glass: system blur materials on other iOS versions, and native
 *              blur (RenderEffect) on Android 12+ (API 31+), where it performs well, and CSS
 *              `backdrop-filter` in web browsers.
 * - `fresh`  — older Android and everything else: the "Fresh Glass" theme (layered frosted
 *              gradients, lit rim, drifting colour backdrop) — feels like glass without live blur.
 * - `solid`  — the user has turned on Reduce Transparency: near-opaque, high-legibility surfaces.
 */
export type GlassMode = 'liquid' | 'blur' | 'fresh' | 'solid';

export interface GlassCapabilities {
  os: string;
  /** `isGlassEffectAPIAvailable()` — the native API exists (guards against early iOS 26 betas). */
  glassApiAvailable: boolean;
  /** `isLiquidGlassAvailable()` — the OS renders Liquid Glass. */
  liquidGlassAvailable: boolean;
  /** iOS accessibility setting. */
  reduceTransparency: boolean;
  /** Android API level (`Platform.Version`); 0 elsewhere. */
  androidApi: number;
}

/** Android 12 — first version with hardware RenderEffect blur. */
export const ANDROID_BLUR_MIN_API = 31;

export function resolveGlassMode(c: GlassCapabilities): GlassMode {
  if (c.reduceTransparency) return 'solid';
  if (c.os === 'ios') return c.glassApiAvailable && c.liquidGlassAvailable ? 'liquid' : 'blur';
  if (c.os === 'android' && c.androidApi >= ANDROID_BLUR_MIN_API) return 'blur';
  if (c.os === 'web') return 'blur';
  return 'fresh';
}

import { isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { resolveGlassMode, type GlassCapabilities, type GlassMode } from './glassMode';

/** Each native check is isolated: a check that throws counts as "not supported". */
function safe(check: () => boolean): boolean {
  try {
    return check() === true;
  } catch {
    return false;
  }
}

/** Synchronous device validation (reduce-transparency is resolved asynchronously afterwards). */
export function detectCapabilities(reduceTransparency = false): GlassCapabilities {
  const ios = Platform.OS === 'ios';
  return {
    os: Platform.OS,
    glassApiAvailable: ios && safe(isGlassEffectAPIAvailable),
    liquidGlassAvailable: ios && safe(isLiquidGlassAvailable),
    reduceTransparency,
    androidApi: Platform.OS === 'android' ? Number(Platform.Version) || 0 : 0,
  };
}

const GlassModeContext = createContext<GlassMode>(resolveGlassMode(detectCapabilities()));

export function GlassModeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<GlassMode>(() => resolveGlassMode(detectCapabilities()));

  useEffect(() => {
    let active = true;
    const apply = (reduce: boolean) => {
      if (active) setMode(resolveGlassMode(detectCapabilities(reduce)));
    };
    // Not every platform implements this setting (e.g. react-native-web) — treat missing as "off".
    if (typeof AccessibilityInfo.isReduceTransparencyEnabled === 'function') {
      AccessibilityInfo.isReduceTransparencyEnabled()
        .then(apply)
        .catch(() => undefined);
    }
    let sub: { remove: () => void } | null = null;
    try {
      sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', apply);
    } catch {
      sub = null;
    }
    return () => {
      active = false;
      sub?.remove();
    };
  }, []);

  useEffect(() => {
    if (__DEV__) console.info(`[glass] ${Platform.OS}: using "${mode}" material`);
  }, [mode]);

  return <GlassModeContext.Provider value={mode}>{children}</GlassModeContext.Provider>;
}

export function useGlassMode(): GlassMode {
  return useContext(GlassModeContext);
}

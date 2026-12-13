import { BlurTargetView } from 'expo-blur';
import { useIsFocused } from 'expo-router';
import { createContext, useContext, useEffect, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { create } from 'zustand';
import { useGlassMode } from '@/theme/GlassModeProvider';
import { Backdrop } from './Backdrop';

export type BlurTargetRef = RefObject<ComponentRef<typeof View> | null>;

/**
 * Android real-time blur works by blurring a specific "blur target" view, and a glass surface
 * must never sit inside the target it blurs. So each screen renders its backdrop inside its own
 * target, and its content (cards, headers, footers) as siblings that blur that target.
 */
const BlurTargetContext = createContext<BlurTargetRef | null>(null);

/** Blur target for glass inside the current screen (null when not needed, e.g. on iOS). */
export function useBlurTarget(): BlurTargetRef | null {
  return useContext(BlurTargetContext);
}

/** The focused screen's target — used by chrome that lives outside screens (the tab bar). */
const useActiveTargetStore = create<{ target: BlurTargetRef | null }>(() => ({ target: null }));

export function useActiveBlurTarget(): BlurTargetRef | null {
  return useActiveTargetStore((s) => s.target);
}

/** Renders the page backdrop (as a blur target on Android) behind `children`. */
export function BackdropScope({ children }: { children: ReactNode }) {
  const mode = useGlassMode();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const needsTarget = Platform.OS === 'android' && mode === 'blur';
  const focused = useIsFocused();

  useEffect(() => {
    if (!needsTarget || !focused) return;
    useActiveTargetStore.setState({ target: ref });
    return () => {
      if (useActiveTargetStore.getState().target === ref) useActiveTargetStore.setState({ target: null });
    };
  }, [needsTarget, focused]);

  return (
    <BlurTargetContext.Provider value={needsTarget ? ref : null}>
      {needsTarget ? (
        <BlurTargetView ref={ref} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Backdrop />
        </BlurTargetView>
      ) : (
        <Backdrop />
      )}
      {children}
    </BlurTargetContext.Provider>
  );
}

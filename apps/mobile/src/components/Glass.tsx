import { BlurView } from 'expo-blur';
import { GlassView } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import { Component, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type ColorValue, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { colors, radii, shadow } from '@/theme';
import { useGlassMode } from '@/theme/GlassModeProvider';
import type { GlassMode } from '@/theme/glassMode';
import { useActiveBlurTarget, useBlurTarget, type BlurTargetRef } from './BackdropScope';

export interface GlassProps extends Omit<ViewProps, 'style'> {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Denser material — for sheets, dialogs and dense text. */
  strong?: boolean;
  /** Tint the glass (e.g. accent for a prominent button). */
  tint?: ColorValue;
  /** Liquid Glass reacts to touch (iOS 26+). */
  interactive?: boolean;
  /** Drop the floating shadow (e.g. glass nested inside glass). */
  flat?: boolean;
  /**
   * What an Android blur surface blurs: the backdrop of the screen it's in (default), or the
   * focused screen's backdrop for chrome that lives outside screens (the tab bar).
   */
  blurSource?: 'screen' | 'active';
}

/**
 * Dark smoky glass whose material depends on the device's validated capability
 * (see `theme/glassMode.ts`): native Liquid Glass, live blur, Fresh Glass or solid.
 */
export function Glass(props: GlassProps) {
  const mode = useGlassMode();
  if (mode === 'liquid') {
    // If the native Liquid Glass view fails to render on this device, fall back to blur.
    return (
      <LiquidBoundary fallback={<GlassSurface {...props} mode="blur" />}>
        <LiquidSurface {...props} />
      </LiquidBoundary>
    );
  }
  return <GlassSurface {...props} mode={mode} />;
}

function radiusOf(style: StyleProp<ViewStyle>): number {
  return (StyleSheet.flatten(style)?.borderRadius as number | undefined) ?? radii.lg;
}

function LiquidSurface({ children, style, tint, interactive, strong: _strong, flat: _flat, blurSource: _src, ...rest }: GlassProps) {
  return (
    <GlassView
      glassEffectStyle="regular"
      colorScheme="dark"
      isInteractive={interactive}
      tintColor={tint}
      style={[{ borderRadius: radiusOf(style) }, style]}
      {...rest}
    >
      {children}
    </GlassView>
  );
}

function GlassSurface({
  children,
  style,
  strong,
  tint,
  flat,
  interactive: _interactive,
  blurSource = 'screen',
  mode: requestedMode,
  ...rest
}: GlassProps & { mode: Exclude<GlassMode, 'liquid'> }) {
  const screenTarget = useBlurTarget();
  const activeTarget = useActiveBlurTarget();
  const target: BlurTargetRef | null = blurSource === 'active' ? activeTarget : screenTarget;
  // Android blur needs a target to blur; without one, use the Fresh Glass material instead.
  const mode = requestedMode === 'blur' && Platform.OS === 'android' && !target ? 'fresh' : requestedMode;
  const radius = radiusOf(style);
  const clip = [StyleSheet.absoluteFill, styles.clip, { borderRadius: radius }];

  if (mode === 'solid') {
    return (
      <View style={[styles.solid, tint ? { backgroundColor: tint as string } : null, { borderRadius: radius }, style]} {...rest}>
        {children}
      </View>
    );
  }

  const tintLayer = tint ? <View style={[StyleSheet.absoluteFill, { backgroundColor: tint, opacity: 0.9 }]} /> : null;

  if (mode === 'blur') {
    // Live blur of what's behind, a smoky veil, a luminous rim and a faint top sheen.
    return (
      <View style={[styles.rim, !flat && shadow.soft, { borderRadius: radius }, style]} {...rest}>
        <View pointerEvents="none" style={clip}>
          {Platform.OS === 'android' ? (
            <BlurView
              blurTarget={target ?? undefined}
              blurMethod="dimezisBlurViewSdk31Plus"
              intensity={strong ? 100 : 70}
              tint="dark"
              style={StyleSheet.absoluteFill}
            />
          ) : (
            <BlurView
              tint={strong ? 'systemThickMaterialDark' : 'systemUltraThinMaterialDark'}
              intensity={strong ? 100 : 80}
              style={StyleSheet.absoluteFill}
            />
          )}
          {tintLayer ?? <View style={[StyleSheet.absoluteFill, { backgroundColor: strong ? VEIL_STRONG : VEIL }]} />}
          <Sheen />
        </View>
        {children}
      </View>
    );
  }

  // Fresh Glass (no live blur): layered smoky gradient, luminous rim and sheen.
  return (
    <View style={[styles.rim, !flat && shadow.soft, { borderRadius: radius }, style]} {...rest}>
      <View pointerEvents="none" style={clip}>
        {tintLayer ?? (
          <LinearGradient
            colors={strong ? FRESH_STRONG : FRESH}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        )}
        <Sheen />
      </View>
      {children}
    </View>
  );
}

const VEIL = 'rgba(255,255,255,0.05)';
const VEIL_STRONG = 'rgba(28,30,38,0.62)';
const FRESH = ['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.05)', 'rgba(255,255,255,0.09)'] as const;
const FRESH_STRONG = ['rgba(48,50,60,0.97)', 'rgba(30,32,40,0.97)', 'rgba(38,40,50,0.97)'] as const;

/** Soft light catching the top of the glass. */
function Sheen() {
  return (
    <LinearGradient
      colors={['rgba(255,255,255,0.14)', 'rgba(255,255,255,0)']}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 0.45 }}
      style={StyleSheet.absoluteFill}
    />
  );
}

class LiquidBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    if (__DEV__) console.warn('[glass] Liquid Glass failed to render; using blur material instead');
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const RIM = StyleSheet.hairlineWidth * 2;

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  // Luminous edge: light catches the top, fades around the sides, nearly gone at the bottom.
  // Android can lose rounded corners when border colours differ per side, so it gets one
  // uniform rim colour (the top highlight still comes from the sheen gradient).
  rim: Platform.select({
    ios: {
      borderWidth: RIM,
      borderTopColor: 'rgba(255,255,255,0.34)',
      borderLeftColor: 'rgba(255,255,255,0.18)',
      borderRightColor: 'rgba(255,255,255,0.12)',
      borderBottomColor: 'rgba(255,255,255,0.06)',
    },
    default: { borderWidth: RIM, borderColor: 'rgba(255,255,255,0.18)' },
  }),
  solid: { backgroundColor: '#1C1C1E', borderWidth: RIM, borderColor: colors.sand },
});

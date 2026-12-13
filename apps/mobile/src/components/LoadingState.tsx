import { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { colors, radii, spacing } from '@/theme';

export function Skeleton({
  width = '100%',
  height = 16,
  radius = radii.sm,
  style,
}: {
  width?: DimensionValue;
  height?: DimensionValue;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduceMotion = useReducedMotion();
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return undefined;
    pulse.value = withRepeat(withTiming(1, { duration: 900 }), -1, true);
    return () => cancelAnimation(pulse);
  }, [reduceMotion, pulse]);
  const animated = useAnimatedStyle(() => ({ opacity: 1 - pulse.value * 0.45 }));
  return <Animated.View style={[{ width, height, borderRadius: radius, backgroundColor: colors.cream }, animated, style]} />;
}

export interface LoadingStateProps {
  variant?: 'list' | 'cards' | 'detail' | 'grid';
  label?: string;
}

/** Skeleton placeholders. The pulse is disabled under Reduce Motion. */
export function LoadingState({ variant = 'list', label = 'Loading' }: LoadingStateProps) {
  return (
    <View style={styles.root} accessibilityRole="progressbar" accessibilityLabel={label} accessibilityState={{ busy: true }}>
      {variant === 'detail' ? (
        <>
          <Skeleton height={14} width="40%" />
          <Skeleton height={30} width="80%" />
          <Skeleton height={260} radius={radii.lg} />
          <Skeleton height={16} />
          <Skeleton height={16} width="92%" />
          <Skeleton height={16} width="70%" />
        </>
      ) : variant === 'grid' ? (
        <View style={styles.grid}>
          {Array.from({ length: 9 }).map((_, i) => (
            <Skeleton key={i} width="31.5%" height={110} radius={radii.sm} />
          ))}
        </View>
      ) : (
        Array.from({ length: variant === 'cards' ? 2 : 4 }).map((_, i) => (
          <View key={i} style={styles.row}>
            {variant === 'list' ? (
              <View style={styles.rail}>
                <Skeleton width={28} height={22} />
                <Skeleton width={28} height={10} />
              </View>
            ) : null}
            <View style={styles.card}>
              <Skeleton height={variant === 'cards' ? 220 : 150} radius={radii.lg} />
              <Skeleton height={18} width="60%" />
              <Skeleton height={14} width="85%" />
            </View>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { padding: spacing.gutter, gap: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.md },
  rail: { width: 40, alignItems: 'center', gap: spacing.xxs },
  card: { flex: 1, gap: spacing.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});

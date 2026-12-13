import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, minTouch, spacing } from '@/theme';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Feather.glyphMap;
  fullWidth?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const palette: Record<ButtonVariant, { bg: string; pressed: string; fg: keyof typeof colors; border?: string }> = {
  primary: { bg: colors.moss, pressed: colors.mossDeep, fg: 'white' },
  secondary: { bg: colors.glass, pressed: colors.glassStrong, fg: 'moss', border: colors.glassBorder },
  ghost: { bg: colors.transparent, pressed: colors.cream, fg: 'moss' },
  danger: { bg: colors.danger, pressed: colors.danger, fg: 'white' },
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  loading = false,
  disabled = false,
  icon,
  fullWidth = true,
  accessibilityHint,
  style,
  testID,
}: ButtonProps) {
  const p = palette[variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={() => {
        if (variant === 'primary') void Haptics.selectionAsync().catch(() => undefined);
        onPress();
      }}
      style={({ pressed }) => [
        styles.base,
        size === 'lg' ? styles.lg : styles.md,
        fullWidth ? styles.full : styles.inline,
        { backgroundColor: pressed ? p.pressed : p.bg },
        p.border ? { borderColor: p.border, borderWidth: 1 } : null,
        variant === 'danger' && pressed ? styles.dangerPressed : null,
        inactive && !loading ? styles.disabled : null,
        style,
      ]}
    >
      {variant === 'primary' || variant === 'danger' ? (
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(255,255,255,0.35)', 'rgba(255,255,255,0)']}
          end={{ x: 0, y: 0.6 }}
          style={[StyleSheet.absoluteFill, styles.sheen]}
        />
      ) : null}
      {/* Keep the label in the layout while loading so the width never jumps. */}
      <View style={[styles.content, loading ? styles.hidden : null]}>
        {icon ? <Feather name={icon} size={18} color={colors[p.fg]} /> : null}
        <Text variant={size === 'lg' ? 'title3' : 'callout'} color={p.fg} numberOfLines={1} capScale>
          {label}
        </Text>
      </View>
      {loading ? <ActivityIndicator style={StyleSheet.absoluteFill} color={colors[p.fg]} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    minHeight: minTouch,
  },
  lg: { minHeight: 52, borderRadius: 26 },
  sheen: { borderRadius: 26 },
  md: { minHeight: minTouch, borderRadius: minTouch / 2 },
  full: { alignSelf: 'stretch' },
  inline: { alignSelf: 'flex-start' },
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  hidden: { opacity: 0 },
  disabled: { opacity: 0.45 },
  dangerPressed: { opacity: 0.85 },
});

import Feather from '@expo/vector-icons/Feather';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { colors, minTouch, type ColorToken } from '@/theme';

export interface IconButtonProps {
  icon: keyof typeof Feather.glyphMap;
  /** Accessibility label — required because the button has no visible text. */
  label: string;
  onPress: () => void;
  color?: ColorToken;
  background?: ColorToken | 'none';
  size?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function IconButton({
  icon,
  label,
  onPress,
  color = 'ink',
  background = 'none',
  size = 22,
  disabled,
  style,
  testID,
}: IconButtonProps) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: background === 'none' ? (pressed ? colors.cream : colors.transparent) : colors[background] },
        pressed && background !== 'none' ? styles.pressed : null,
        disabled ? styles.disabled : null,
        style,
      ]}
    >
      <Feather name={icon} size={size} color={colors[color]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    width: minTouch,
    height: minTouch,
    borderRadius: minTouch / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.4 },
});

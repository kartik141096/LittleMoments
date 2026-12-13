import Feather from '@expo/vector-icons/Feather';
import { Pressable, StyleSheet } from 'react-native';
import { colors, minTouch, spacing } from '@/theme';
import { Text } from './Text';

export interface TagChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  /** Leading icon, e.g. "plus" for an "Add tag" chip. */
  icon?: keyof typeof Feather.glyphMap;
  /** Compact, non-interactive display (e.g. on cards). */
  compact?: boolean;
  testID?: string;
}

export function TagChip({ label, selected = false, onPress, icon, compact, testID }: TagChipProps) {
  const content = (
    <>
      {icon ? <Feather name={icon} size={14} color={selected ? colors.ink : colors.inkSoft} /> : null}
      <Text variant="caption" color={selected ? 'ink' : 'inkSoft'} numberOfLines={1}>
        {label}
      </Text>
    </>
  );
  if (!onPress) {
    return (
      <Pressable disabled style={[styles.chip, compact && styles.compact, selected && styles.selected]} testID={testID}>
        {content}
      </Pressable>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6 }}
      style={({ pressed }) => [styles.chip, styles.touch, selected && styles.selected, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

// Exact half-height radii (Android can render `borderRadius: 999` square on re-render).
const CHIP = 32;
const CHIP_TOUCH = minTouch - 8;
const CHIP_COMPACT = 22;

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs - 2,
    minHeight: CHIP,
    borderRadius: CHIP / 2,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    backgroundColor: colors.glass,
  },
  touch: { minHeight: CHIP_TOUCH, borderRadius: CHIP_TOUCH / 2 },
  compact: { minHeight: CHIP_COMPACT, borderRadius: CHIP_COMPACT / 2, paddingHorizontal: spacing.xs, paddingVertical: 2, backgroundColor: colors.sage, borderColor: colors.transparent },
  selected: { backgroundColor: colors.sage, borderColor: colors.sage },
  pressed: { opacity: 0.8 },
});

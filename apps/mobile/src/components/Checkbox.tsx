import Feather from '@expo/vector-icons/Feather';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, minTouch, radii, spacing } from '@/theme';

export function Checkbox({
  checked,
  onChange,
  label,
  children,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Accessibility label. */
  label: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={label}
        accessibilityState={{ checked }}
        onPress={() => onChange(!checked)}
        style={styles.hit}
      >
        <View style={[styles.box, checked && styles.checked]}>
          {checked ? <Feather name="check" size={16} color={colors.white} /> : null}
        </View>
      </Pressable>
      <View style={styles.text}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  hit: { width: minTouch, height: minTouch, alignItems: 'flex-start', justifyContent: 'center' },
  box: {
    width: 24,
    height: 24,
    borderRadius: radii.sm - 2,
    borderWidth: 1.5,
    borderColor: colors.sand,
    backgroundColor: colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checked: { backgroundColor: colors.moss, borderColor: colors.moss },
  text: { flex: 1, paddingLeft: spacing.xxs },
});

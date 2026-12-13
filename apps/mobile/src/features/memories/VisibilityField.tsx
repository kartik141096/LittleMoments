import Feather from '@expo/vector-icons/Feather';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { colors, radii, spacing } from '@/theme';

/**
 * Memories are private. Family sharing (Phase 6) isn't available yet, so we show it as an
 * honest, disabled option rather than a choice that can't work.
 */
export function VisibilityField() {
  return (
    <View style={styles.wrap}>
      <View style={styles.segment} accessibilityRole="radiogroup" accessibilityLabel="Who can see this memory">
        <View style={[styles.option, styles.selected]} accessibilityRole="radio" accessibilityState={{ selected: true }} accessibilityLabel="Private">
          <Feather name="lock" size={14} color={colors.ink} />
          <Text variant="callout">Private</Text>
        </View>
        <View
          style={[styles.option, styles.disabled]}
          accessibilityRole="radio"
          accessibilityState={{ selected: false, disabled: true }}
          accessibilityLabel="Shared with family, coming soon"
        >
          <Feather name="users" size={14} color={colors.mist} />
          <Text variant="callout" color="mist">
            Shared with family
          </Text>
        </View>
      </View>
      <Text variant="caption" color="mist">
        Only you can see this memory. Family sharing is coming soon.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  segment: { flexDirection: 'row', backgroundColor: colors.cream, borderRadius: radii.md, padding: 4, gap: 4 },
  option: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxs,
    minHeight: 40,
    borderRadius: radii.md - 4,
  },
  selected: { backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder },
  disabled: { opacity: 0.7 },
});

import Feather from '@expo/vector-icons/Feather';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, minTouch, spacing, type ColorToken } from '@/theme';
import { Text } from './Text';

export interface ListRowProps {
  label: string;
  value?: string;
  description?: string;
  icon?: keyof typeof Feather.glyphMap;
  onPress?: () => void;
  tone?: 'default' | 'danger';
  right?: ReactNode;
  chevron?: boolean;
  testID?: string;
}

export function ListRow({ label, value, description, icon, onPress, tone = 'default', right, chevron, testID }: ListRowProps) {
  const color: ColorToken = tone === 'danger' ? 'danger' : 'ink';
  const showChevron = chevron ?? !!onPress;
  const inner = (
    <>
      {icon ? <Feather name={icon} size={20} color={tone === 'danger' ? colors.danger : colors.mist} /> : null}
      <View style={styles.text}>
        <Text variant="body" color={color}>
          {label}
        </Text>
        {description ? (
          <Text variant="caption" color="mist">
            {description}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="callout" color="inkSoft" numberOfLines={1} style={styles.value}>
          {value}
        </Text>
      ) : null}
      {right}
      {showChevron ? <Feather name="chevron-right" size={20} color={colors.mist} /> : null}
    </>
  );
  if (!onPress) {
    return (
      <View style={styles.row} testID={testID} accessible accessibilityLabel={[label, value, description].filter(Boolean).join(', ')}>
        {inner}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      accessibilityHint={description}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {inner}
    </Pressable>
  );
}

/** A titled group of rows on a cream card. */
export function ListSection({ title, children, footer }: { title?: string; children: ReactNode; footer?: string }) {
  return (
    <View style={styles.section}>
      {title ? (
        <Text variant="overline" color="mist" style={styles.sectionTitle}>
          {title}
        </Text>
      ) : null}
      <View style={styles.card}>{children}</View>
      {footer ? (
        <Text variant="caption" color="mist" style={styles.footer}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: minTouch + 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.sand,
  },
  pressed: { backgroundColor: colors.sand },
  text: { flex: 1, gap: 2 },
  value: { maxWidth: '45%' },
  section: { gap: spacing.xs },
  sectionTitle: { marginLeft: spacing.xxs },
  card: { backgroundColor: colors.cream, borderRadius: 14, overflow: 'hidden' },
  footer: { marginHorizontal: spacing.xxs },
});

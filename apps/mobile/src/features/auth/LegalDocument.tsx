import { StyleSheet, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Text } from '@/components/Text';
import { colors, radii, spacing } from '@/theme';

/** Simple in-app policy text. Clearly marked as a draft until the final documents are published. */
export function LegalDocument({ title, sections }: { title: string; sections: { heading: string; body: string }[] }) {
  return (
    <Screen header={<ScreenHeader title={title} />}>
      <View style={styles.notice} accessibilityRole="alert">
        <Text variant="callout" color="ink">
          Draft placeholder
        </Text>
        <Text variant="caption" color="inkSoft">
          This is a draft summary while Little Moments is in early development. It is not the final legal text and
          will be replaced before public release.
        </Text>
      </View>
      <View style={styles.body}>
        {sections.map((s) => (
          <View key={s.heading} style={styles.section}>
            <Text variant="title2" accessibilityRole="header">
              {s.heading}
            </Text>
            <Text variant="body" color="inkSoft">
              {s.body}
            </Text>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  notice: {
    backgroundColor: colors.cream,
    borderColor: colors.peach,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xxs,
    marginTop: spacing.xs,
  },
  body: { gap: spacing.xl, marginTop: spacing.xl },
  section: { gap: spacing.xs },
});

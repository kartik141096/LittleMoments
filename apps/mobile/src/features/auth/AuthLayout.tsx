import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Text } from '@/components/Text';
import { spacing } from '@/theme';

/** Shared frame for auth forms: back button, serif heading, gentle intro line. */
export function AuthLayout({
  title,
  intro,
  children,
  footer,
  showBack = true,
  onBack,
}: {
  title: string;
  intro?: string;
  children: ReactNode;
  footer?: ReactNode;
  showBack?: boolean;
  onBack?: () => void;
}) {
  return (
    <Screen header={<ScreenHeader leading={showBack ? 'back' : 'none'} onLeadingPress={onBack} />} footer={footer}>
      <View style={styles.head}>
        <Text variant="title1" accessibilityRole="header">
          {title}
        </Text>
        {intro ? (
          <Text variant="body" color="inkSoft">
            {intro}
          </Text>
        ) : null}
      </View>
      <View style={styles.body}>{children}</View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: spacing.xs, marginTop: spacing.xs, marginBottom: spacing.xl },
  body: { gap: spacing.md },
});

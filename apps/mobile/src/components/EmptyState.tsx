import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { motion, spacing } from '@/theme';
import { Button } from './Button';
import { Illustration, type IllustrationName } from './Illustration';
import { Text } from './Text';

export interface EmptyStateProps {
  title: string;
  message?: string;
  illustration?: IllustrationName;
  actionLabel?: string;
  onAction?: () => void;
  testID?: string;
}

export function EmptyState({ title, message, illustration = 'journal', actionLabel, onAction, testID }: EmptyStateProps) {
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View
      testID={testID}
      entering={reduceMotion ? undefined : FadeIn.duration(motion.slow)}
      style={styles.root}
    >
      <Illustration name={illustration} />
      <View style={styles.copy}>
        <Text variant="title2" align="center" accessibilityRole="header">
          {title}
        </Text>
        {message ? (
          <Text variant="body" color="inkSoft" align="center">
            {message}
          </Text>
        ) : null}
      </View>
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} fullWidth={false} style={styles.action} /> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', paddingHorizontal: spacing.xxl, paddingVertical: spacing.xxxl, gap: spacing.lg },
  copy: { gap: spacing.xs, maxWidth: 340 },
  action: { alignSelf: 'center' },
});

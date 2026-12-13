import { StyleSheet, View } from 'react-native';
import { errorMessage } from '@/api/errors';
import { spacing } from '@/theme';
import { Button } from './Button';
import { Illustration } from './Illustration';
import { Text } from './Text';

export interface ErrorStateProps {
  error?: unknown;
  title?: string;
  onRetry?: () => void;
  compact?: boolean;
}

export function ErrorState({ error, title = 'This page didn’t load', onRetry, compact }: ErrorStateProps) {
  return (
    <View style={[styles.root, compact && styles.compact]} accessibilityLiveRegion="polite">
      {!compact ? <Illustration name="cloud" size={110} /> : null}
      <Text variant={compact ? 'title3' : 'title2'} align="center">
        {title}
      </Text>
      <Text variant="body" color="inkSoft" align="center">
        {errorMessage(error, 'Something went wrong. Your memories are safe — please try again.')}
      </Text>
      {onRetry ? <Button label="Try again" variant="secondary" fullWidth={false} onPress={onRetry} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', padding: spacing.xxl, gap: spacing.sm },
  compact: { padding: spacing.lg },
});

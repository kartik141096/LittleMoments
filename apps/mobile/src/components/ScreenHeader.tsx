import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing } from '@/theme';
import { IconButton } from './IconButton';
import { Text } from './Text';

export interface ScreenHeaderProps {
  title?: string;
  /** "back" (chevron) or "close" (x) for modals. */
  leading?: 'back' | 'close' | 'none';
  onLeadingPress?: () => void;
  right?: ReactNode;
}

export function ScreenHeader({ title, leading = 'back', onLeadingPress, right }: ScreenHeaderProps) {
  const handle = onLeadingPress ?? (() => (router.canGoBack() ? router.back() : router.replace('/')));
  return (
    <View style={styles.row}>
      <View style={styles.side}>
        {leading !== 'none' ? (
          <IconButton
            icon={leading === 'back' ? 'chevron-left' : 'x'}
            label={leading === 'back' ? 'Back' : 'Close'}
            onPress={handle}
            size={24}
          />
        ) : null}
      </View>
      <Text variant="title3" numberOfLines={1} style={styles.title} accessibilityRole="header" capScale>
        {title ?? ''}
      </Text>
      <View style={[styles.side, styles.right]}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.xs, minHeight: 52 },
  side: { minWidth: 88, flexDirection: 'row' },
  right: { justifyContent: 'flex-end' },
  title: { flex: 1, textAlign: 'center' },
});

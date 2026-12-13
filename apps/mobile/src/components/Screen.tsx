import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '@/theme';
import { BackdropScope } from './BackdropScope';
import { CONTENT_MAX_WIDTH, useIsDesktop } from '@/hooks/useLayout';
import { useTabBarInset } from './tabBarInset';

export interface ScreenProps {
  children: ReactNode;
  /** Scrollable content (default true). Use false for screens that host their own list. */
  scroll?: boolean;
  /** Apply the top safe-area inset (false when a header handles it). */
  edgesTop?: boolean;
  edgesBottom?: boolean;
  padded?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  header?: ReactNode;
  footer?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  testID?: string;
}

/** Safe-area + keyboard aware page wrapper over the soft glass backdrop. */
export function Screen({
  children,
  scroll = true,
  edgesTop = true,
  edgesBottom = true,
  padded = true,
  contentStyle,
  header,
  footer,
  refreshing,
  onRefresh,
  testID,
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  const tabInset = useTabBarInset();
  const desktop = useIsDesktop();
  const pad = padded ? { paddingHorizontal: desktop ? spacing.xxl : spacing.gutter } : null;
  const bottomPad = tabInset.bottom || (edgesBottom && !footer ? insets.bottom : 0) + spacing.xxl;
  return (
    <View style={[styles.root, { paddingTop: edgesTop ? insets.top : 0, paddingLeft: tabInset.left }]} testID={testID}>
      <BackdropScope>
        {/* Phones: full width. Desktop: a centred reading column beside the sidebar. */}
        <View style={[styles.flex, desktop && styles.column]}>
          {header}
          <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            {scroll ? (
              <ScrollView
                style={styles.flex}
                contentContainerStyle={[pad, { paddingBottom: bottomPad }, contentStyle]}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="interactive"
                showsVerticalScrollIndicator={false}
                refreshControl={
                  onRefresh ? (
                    <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.moss} colors={[colors.moss]} />
                  ) : undefined
                }
              >
                {children}
              </ScrollView>
            ) : (
              <View style={[styles.flex, pad, contentStyle, tabInset.bottom ? { paddingBottom: tabInset.bottom } : null]}>{children}</View>
            )}
            {footer ? (
              <View style={[styles.footer, desktop && styles.footerDesktop, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
                {footer}
              </View>
            ) : null}
          </KeyboardAvoidingView>
        </View>
      </BackdropScope>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ivory },
  flex: { flex: 1 },
  column: { width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
  footerDesktop: { borderTopWidth: 0, backgroundColor: colors.transparent, paddingHorizontal: spacing.xxl },
  footer: {
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.sm,
    backgroundColor: colors.chrome,
    borderTopWidth: StyleSheet.hairlineWidth * 2,
    borderTopColor: colors.glassBorder,
  },
});

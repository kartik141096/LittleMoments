import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { colors, motion, radii, spacing } from '@/theme';
import { IconButton } from './IconButton';
import { Text } from './Text';

export interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  /** Wrap content in a ScrollView (default true). */
  scroll?: boolean;
  /** Prevent closing by tapping the backdrop (e.g. while recording). */
  dismissable?: boolean;
  children: ReactNode;
  testID?: string;
}

const OFFSCREEN = 640;

/** Bottom sheet with a grabber, `xl` corners and a fading backdrop. Built on Modal for robustness. */
export function Sheet({ visible, onClose, title, scroll = true, dismissable = true, children, testID }: SheetProps) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const progress = useSharedValue(0);

  useEffect(() => {
    const duration = reduceMotion ? 0 : visible ? motion.slow : motion.fast;
    if (visible) {
      setMounted(true);
      progress.value = withTiming(1, { duration, easing: Easing.out(Easing.cubic) });
      return undefined;
    }
    progress.value = withTiming(0, { duration, easing: Easing.in(Easing.quad) });
    const t = setTimeout(() => setMounted(false), duration);
    return () => clearTimeout(t);
  }, [visible, reduceMotion, progress]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * (reduceMotion ? 0 : OFFSCREEN) }],
    opacity: reduceMotion ? progress.value : 1,
  }));

  if (!mounted) return null;

  const body = scroll ? (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={styles.scrollContent}>{children}</View>
  );

  return (
    <Modal
      transparent
      visible
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        if (dismissable) onClose();
      }}
    >
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={() => dismissable && onClose()}
          />
        </Animated.View>
        <Animated.View
          testID={testID}
          accessibilityViewIsModal
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.md) }, sheetStyle]}
        >
          <View style={styles.grabber} />
          {title ? (
            <View style={styles.header}>
              <Text variant="title2" style={styles.title} accessibilityRole="header">
                {title}
              </Text>
              {dismissable ? <IconButton icon="x" label="Close" color="inkSoft" onPress={onClose} /> : null}
            </View>
          ) : null}
          {body}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: colors.backdrop },
  sheet: {
    backgroundColor: colors.glassStrong,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderBottomWidth: 0,
    borderColor: colors.glassBorder,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    maxHeight: '92%',
    paddingTop: spacing.xs,
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: radii.full,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    marginBottom: spacing.xs,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing.gutter,
    paddingRight: spacing.xs,
  },
  title: { flex: 1 },
  scrollContent: { paddingHorizontal: spacing.gutter, paddingTop: spacing.xs, paddingBottom: spacing.md },
});

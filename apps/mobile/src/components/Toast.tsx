import Feather from '@expo/vector-icons/Feather';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInUp, FadeOut, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useUiStore, type Toast as ToastModel } from '@/stores/uiStore';
import { colors, motion, radii, shadow, spacing } from '@/theme';
import { Text } from './Text';

const DISMISS_AFTER_MS = 3000;

function ToastView({ toast }: { toast: ToastModel }) {
  const dismiss = useUiStore((s) => s.dismissToast);
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    const t = setTimeout(() => dismiss(toast.id), DISMISS_AFTER_MS);
    return () => clearTimeout(t);
  }, [dismiss, toast.id]);

  const icon = toast.tone === 'error' ? 'alert-circle' : toast.tone === 'success' ? 'check' : 'feather';
  return (
    <Animated.View
      entering={reduceMotion ? FadeIn.duration(0) : FadeInUp.duration(motion.normal)}
      exiting={reduceMotion ? FadeOut.duration(0) : FadeOutUp.duration(motion.fast)}
    >
      <Pressable
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityHint="Tap to dismiss"
        onPress={() => dismiss(toast.id)}
        style={styles.toast}
      >
        <Feather name={icon} size={18} color={toast.tone === 'error' ? colors.peach : colors.sage} />
        <Text variant="callout" color="ivory" style={styles.message}>
          {toast.message}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

/** Renders queued toasts at the top of the screen. Mount once at the root. */
export function ToastHost() {
  const toasts = useUiStore((s) => s.toasts);
  const insets = useSafeAreaInsets();
  if (toasts.length === 0) return null;
  return (
    <View pointerEvents="box-none" style={[styles.host, { top: insets.top + spacing.xs }]}>
      {toasts.map((t) => (
        <ToastView key={t.id} toast={t} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: spacing.gutter, right: spacing.gutter, gap: spacing.xs, zIndex: 1000 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(58, 58, 64, 0.94)',
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    borderRadius: radii.full,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    ...shadow.soft,
  },
  message: { flex: 1 },
});

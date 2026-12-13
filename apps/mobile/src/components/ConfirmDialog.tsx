import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { colors, motion, radii, shadow, spacing } from '@/theme';
import { Button } from './Button';
import { Text } from './Text';

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive,
  loading,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const reduceMotion = useReducedMotion();
  if (!visible) return null;
  return (
    <Modal transparent visible animationType="fade" statusBarTranslucent onRequestClose={() => {
      if (!loading) onCancel();
    }}>
      <View style={styles.root}>
        <Pressable
          style={[StyleSheet.absoluteFill, styles.backdrop]}
          accessibilityRole="button"
          accessibilityLabel={cancelLabel}
          onPress={() => !loading && onCancel()}
        />
        <Animated.View
          entering={reduceMotion ? FadeIn.duration(0) : ZoomIn.duration(motion.normal).withInitialValues({ transform: [{ scale: 0.96 }] })}
          style={styles.card}
          accessibilityViewIsModal
          accessibilityRole="alert"
        >
          <Text variant="title2" align="center">
            {title}
          </Text>
          {message ? (
            <Text variant="body" color="inkSoft" align="center">
              {message}
            </Text>
          ) : null}
          <View style={styles.actions}>
            <Button
              label={confirmLabel}
              variant={destructive ? 'danger' : 'primary'}
              loading={loading}
              onPress={onConfirm}
            />
            <Button label={cancelLabel} variant="ghost" disabled={loading} onPress={onCancel} />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl },
  backdrop: { backgroundColor: colors.backdrop },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.glassStrong,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.glassBorder,
    borderRadius: radii.xl,
    padding: spacing.xl,
    gap: spacing.sm,
    ...shadow.soft,
  },
  actions: { marginTop: spacing.sm, gap: spacing.xs },
});

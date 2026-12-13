import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { errorMessage, isApiError } from '@/api/errors';
import { usersApi } from '@/api/users';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { useAuthStore } from '@/stores/authStore';
import { toast } from '@/stores/uiStore';
import { colors, radii, spacing } from '@/theme';

export default function DeleteAccountScreen() {
  const signOut = useAuthStore((s) => s.signOut);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const remove = async () => {
    setDeleting(true);
    try {
      await usersApi.deleteAccount(password);
      setConfirm(false);
      await signOut();
      toast('Your account has been deleted. Thank you for the moments you shared with us.');
    } catch (e) {
      setConfirm(false);
      setError(isApiError(e) && (e.status === 401 || e.status === 403 || e.code === 'INVALID_CREDENTIALS') ? 'That password isn’t right.' : errorMessage(e));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Screen
      header={<ScreenHeader title="Delete account" />}
      footer={
        <Button
          label="Delete my account"
          variant="danger"
          disabled={!password}
          onPress={() => {
            setError(null);
            setConfirm(true);
          }}
        />
      }
    >
      <View style={styles.content}>
        <View style={styles.warning}>
          <Text variant="title2">Before you go</Text>
          <Text variant="body" color="inkSoft">
            Deleting your account removes your journal, including every memory, photo, video and voice note you have
            saved, and the child profiles you created. This can’t be undone.
          </Text>
          <Text variant="body" color="inkSoft">
            If there’s anything you’d like to keep, save it to your device from each memory first.
          </Text>
        </View>
        <TextField
          label="Enter your password to confirm"
          value={password}
          onChangeText={setPassword}
          secureToggle
          autoCapitalize="none"
          autoComplete="current-password"
          error={error}
        />
      </View>
      <ConfirmDialog
        visible={confirm}
        title="Delete your account and journal?"
        message="All memories and media will be permanently removed. You’ll be signed out on every device."
        confirmLabel="Delete everything"
        cancelLabel="Keep my account"
        destructive
        loading={deleting}
        onCancel={() => setConfirm(false)}
        onConfirm={remove}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.xl, paddingTop: spacing.md },
  warning: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radii.lg,
    backgroundColor: colors.cream,
    borderWidth: 1,
    borderColor: colors.peach,
  },
});

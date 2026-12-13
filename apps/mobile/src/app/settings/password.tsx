import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { isApiError } from '@/api/errors';
import { usersApi } from '@/api/users';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { passwordError, passwordHint } from '@/features/auth/password';
import { toast } from '@/stores/uiStore';
import { spacing } from '@/theme';

export default function ChangePasswordScreen() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [errors, setErrors] = useState<Partial<Record<'current' | 'next' | 'form', string>>>({});
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const e: typeof errors = {};
    if (!current) e.current = 'Please enter your current password.';
    const pw = passwordError(next);
    if (pw) e.next = pw;
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      await usersApi.changePassword({ currentPassword: current, newPassword: next });
      toast('Password changed. Your other devices have been signed out.', 'success');
      router.back();
    } catch (err) {
      if (isApiError(err) && (err.code === 'INVALID_CREDENTIALS' || err.status === 401 || err.status === 403)) {
        setErrors({ current: err.message });
      } else if (isApiError(err)) {
        setErrors({ next: err.fieldMessage('newPassword'), form: err.details.length ? undefined : err.message });
      } else {
        setErrors({ form: 'Something went wrong. Please try again.' });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen header={<ScreenHeader title="Change password" />} footer={<Button label="Change password" onPress={save} loading={saving} />}>
      <View style={styles.form}>
        <TextField
          label="Current password"
          value={current}
          onChangeText={setCurrent}
          secureToggle
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
          error={errors.current}
        />
        <TextField
          label="New password"
          value={next}
          onChangeText={setNext}
          secureToggle
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          hint={passwordHint(next)}
          error={errors.next}
        />
        {errors.form ? (
          <Text variant="callout" color="danger">
            {errors.form}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ form: { gap: spacing.md, paddingTop: spacing.md } });

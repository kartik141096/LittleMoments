import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { errorMessage } from '@/api/errors';
import { usersApi } from '@/api/users';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { useAuthStore } from '@/stores/authStore';
import { toast } from '@/stores/uiStore';
import { spacing } from '@/theme';

export default function AccountScreen() {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const [name, setName] = useState(user?.name ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!name.trim()) {
      setError('Please enter your name.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      setUser(await usersApi.updateMe({ name: name.trim() }));
      toast('Your name has been updated.', 'success');
      router.back();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      header={<ScreenHeader title="Account" />}
      footer={<Button label="Save" onPress={save} loading={saving} disabled={name.trim() === user?.name} />}
    >
      <View style={styles.form}>
        <TextField label="Your name" value={name} onChangeText={setName} autoComplete="name" error={error} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg, paddingTop: spacing.md },
});

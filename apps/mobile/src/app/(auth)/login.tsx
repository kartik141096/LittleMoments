import { router } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { TextInput } from 'react-native';
import { authApi } from '@/api/auth';
import { errorMessage } from '@/api/errors';
import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { deviceName } from '@/features/auth/deviceName';
import { isPlausibleEmail } from '@/features/auth/password';
import { useAuthStore } from '@/stores/authStore';

export default function LoginScreen() {
  const signIn = useAuthStore((s) => s.signIn);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const submit = async () => {
    if (!isPlausibleEmail(email) || !password) {
      setError('Please enter your sign-in address and password.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const response = await authApi.login({ email: email.trim().toLowerCase(), password, deviceName: deviceName() });
      await signIn(response);
    } catch (e) {
      setError(errorMessage(e, 'We couldn’t sign you in. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      intro="Your journal is right where you left it."
      footer={<Button label="Log in" onPress={submit} loading={loading} testID="login-submit" />}
    >
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="username"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        submitBehavior="submit"
      />
      <TextField
        ref={passwordRef}
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureToggle
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      {error ? (
        <Text variant="callout" color="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <Button
        label="New here? Create an account"
        variant="ghost"
        size="md"
        fullWidth={false}
        onPress={() => router.replace('/register')}
        testID="login-to-register"
      />
    </AuthLayout>
  );
}

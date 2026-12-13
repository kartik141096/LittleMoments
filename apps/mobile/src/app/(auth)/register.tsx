import { router } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { authApi } from '@/api/auth';
import { isApiError } from '@/api/errors';
import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { isPlausibleEmail, passwordError, passwordHint } from '@/features/auth/password';
import { useAuthStore } from '@/stores/authStore';
import { spacing } from '@/theme';

type Errors = Partial<Record<'name' | 'email' | 'password' | 'form', string>>;

export default function RegisterScreen() {
  const signIn = useAuthStore((s) => s.signIn);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const submit = async () => {
    const next: Errors = {};
    if (!name.trim()) next.name = 'Please tell us your name.';
    if (!isPlausibleEmail(email)) next.email = 'Please enter a valid email address.';
    const pwError = passwordError(password);
    if (pwError) next.password = pwError;
    setErrors(next);
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      const response = await authApi.register({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
      await signIn(response);
    } catch (e) {
      if (isApiError(e)) {
        setErrors({
          name: e.fieldMessage('name'),
          email: e.code === 'ACCOUNT_ALREADY_EXISTS' ? e.message : e.fieldMessage('email'),
          password: e.fieldMessage('password'),
          form: e.details.length || e.code === 'ACCOUNT_ALREADY_EXISTS' ? undefined : e.message,
        });
      } else {
        setErrors({ form: 'Something went wrong. Please try again.' });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Begin your journal"
      intro="Create a private space for your child’s little moments. Only you can see what you save."
      footer={<Button label="Create account" onPress={submit} loading={loading} testID="register-submit" />}
    >
      <TextField
        label="Your name"
        value={name}
        onChangeText={setName}
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        onSubmitEditing={() => emailRef.current?.focus()}
        submitBehavior="submit"
        error={errors.name}
      />
      <TextField
        ref={emailRef}
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        submitBehavior="submit"
        error={errors.email}
      />
      <TextField
        ref={passwordRef}
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureToggle
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        error={errors.password}
        hint={passwordHint(password)}
      />
      {errors.form ? (
        <Text variant="callout" color="danger" style={styles.form} accessibilityLiveRegion="polite">
          {errors.form}
        </Text>
      ) : null}
      <Button
        label="Already have an account? Log in"
        variant="ghost"
        size="md"
        fullWidth={false}
        onPress={() => router.replace('/login')}
        testID="register-to-login"
      />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({ form: { marginTop: spacing.xs } });

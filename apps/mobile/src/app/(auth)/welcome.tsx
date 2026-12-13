import { router } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { Button } from '@/components/Button';
import { Logo } from '@/components/Logo';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { fonts, motion, spacing } from '@/theme';

export default function WelcomeScreen() {
  const reduceMotion = useReducedMotion();
  const enter = (delay: number) => (reduceMotion ? undefined : FadeInDown.duration(motion.slow).delay(delay));
  return (
    <Screen
      contentStyle={styles.content}
      footer={
        <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(motion.slow).delay(360)} style={styles.actions}>
          <Button label="Create an account" onPress={() => router.push('/register')} />
          <Button label="I already have an account" variant="ghost" onPress={() => router.push('/login')} />
          {Platform.OS === 'web' ? (
            <Button label="Get the phone app" variant="ghost" size="md" icon="download" onPress={() => router.push('/get-app')} />
          ) : null}
        </Animated.View>
      }
    >
      <View style={styles.centre}>
        <Animated.View entering={enter(0)}>
          <Logo size={136} />
        </Animated.View>
        <Animated.View entering={enter(120)} style={styles.copy}>
          <Text variant="display" align="center" accessibilityRole="header">
            Little Moments
          </Text>
          <Text variant="title2" color="inkSoft" align="center" style={styles.tagline}>
            Every little moment, preserved for a lifetime.
          </Text>
        </Animated.View>
        <Animated.View entering={enter(240)}>
          <Text variant="body" color="inkSoft" align="center" style={styles.message}>
            A quiet, private journal for the photos, sounds and stories of your child’s early years — kept safe, just for your family.
          </Text>
        </Animated.View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1 },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xl, paddingVertical: spacing.xxxl },
  copy: { gap: spacing.sm },
  tagline: { fontFamily: fonts.serifItalic, fontWeight: '500' },
  message: { maxWidth: 320 },
  actions: { gap: spacing.xs },
});

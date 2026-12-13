import type { LetterSummaryDto } from '@little-moments/shared';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { lettersApi } from '@/api/letters';
import { queryKeys } from '@/api/queryKeys';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useActiveChild } from '@/features/children/hooks';
import { LetterCard } from '@/features/letters/LetterCard';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { motion, spacing } from '@/theme';

/** Sealed letters first, soonest to open; then open letters, newest written first. */
function split(letters: LetterSummaryDto[]) {
  const sealed = letters
    .filter((l) => l.sealed)
    .sort((a, b) => (a.unlock.opensOn ?? '').localeCompare(b.unlock.opensOn ?? ''));
  const open = letters.filter((l) => !l.sealed);
  return { sealed, open };
}

export default function LettersScreen() {
  const { child, isLoading: childLoading } = useActiveChild();
  const reduceMotion = useReducedMotion();
  const childId = child?.id ?? '';
  const name = child?.name ?? 'your child';
  const letters = useQuery({ queryKey: queryKeys.letters(childId), queryFn: () => lettersApi.list(childId), enabled: !!childId });
  const groups = useMemo(() => split(letters.data ?? []), [letters.data]);
  const write = () => router.push('/letter/new');
  const openLetter = (id: string) => router.push({ pathname: '/letter/[id]', params: { id } });

  let body: React.ReactNode;
  if (childLoading || letters.isPending) {
    body = <LoadingState variant="cards" label="Loading letters" />;
  } else if (letters.isError) {
    body = <ErrorState error={letters.error} title="Your letters didn’t load" onRetry={() => void letters.refetch()} />;
  } else if ((letters.data ?? []).length === 0) {
    body = (
      <EmptyState
        illustration="letter"
        title={`Your first letter to ${name}`}
        message={`Write about today, or seal a letter for ${name} to open on a birthday years from now. Only you can read it until then.`}
        actionLabel="Write a letter"
        onAction={write}
      />
    );
  } else {
    body = (
      <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(motion.normal)} style={styles.sections}>
        {groups.sealed.length > 0 ? (
          <View style={styles.section}>
            <Text variant="overline" color="mist">
              Waiting to be opened · {groups.sealed.length}
            </Text>
            {groups.sealed.map((l) => (
              <LetterCard key={l.id} letter={l} childName={name} onPress={() => openLetter(l.id)} />
            ))}
          </View>
        ) : null}
        {groups.open.length > 0 ? (
          <View style={styles.section}>
            <Text variant="overline" color="mist">
              Letters you can read · {groups.open.length}
            </Text>
            {groups.open.map((l) => (
              <LetterCard key={l.id} letter={l} childName={name} onPress={() => openLetter(l.id)} />
            ))}
          </View>
        ) : null}
      </Animated.View>
    );
  }

  const hasLetters = (letters.data ?? []).length > 0;

  return (
    <Screen contentStyle={styles.content} refreshing={letters.isRefetching} onRefresh={() => void letters.refetch()}>
      <View style={styles.header}>
        <Text variant="title1" accessibilityRole="header">
          Letters to {name}
        </Text>
        <Text variant="body" color="inkSoft">
          Words for {name} to read one day — open now, or sealed until a date or birthday you choose.
        </Text>
        {hasLetters ? <Button label="Write a letter" icon="edit-3" onPress={write} testID="write-letter" /> : null}
      </View>
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.xl, paddingTop: spacing.lg },
  header: { gap: spacing.sm },
  sections: { gap: spacing.xl },
  section: { gap: spacing.sm },
});

import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View, type ListViewToken } from 'react-native';
import { Button } from '@/components/Button';
import { Illustration, type IllustrationName } from '@/components/Illustration';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { colors, radii, spacing } from '@/theme';

interface Page {
  key: string;
  illustration: IllustrationName;
  title: string;
  body: string;
}

const PAGES: Page[] = [
  {
    key: 'private',
    illustration: 'journal',
    title: 'Saved privately, just for you',
    body: 'Your journal is private by default. Nothing is shared, posted or shown to anyone unless you choose to.',
  },
  {
    key: 'everything',
    illustration: 'photos',
    title: 'Photos, videos, voices and words',
    body: 'Keep the first giggle, the wobbly steps and the funny things they say — all in one calm place.',
  },
  {
    key: 'organised',
    illustration: 'cloud',
    title: 'Organised by date, automatically',
    body: 'Every memory finds its place on a gentle timeline, so you can wander back to any month in a moment.',
  },
  {
    key: 'family',
    illustration: 'letter',
    title: 'Invite family later — you stay in control',
    body: 'Family sharing is coming soon. When it arrives, you’ll decide exactly who can see what.',
  },
];

export default function IntroScreen() {
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const listRef = useRef<FlatList<Page>>(null);
  const onViewable = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const first = viewableItems[0];
    if (first?.index != null) setIndex(first.index);
  }).current;

  const last = index === PAGES.length - 1;
  const next = () => {
    if (last) router.push('/child-profile');
    else listRef.current?.scrollToIndex({ index: index + 1, animated: true });
  };

  return (
    <Screen
      scroll={false}
      padded={false}
      footer={
        <View style={styles.footer}>
          <View style={styles.dots} accessibilityLabel={`Page ${index + 1} of ${PAGES.length}`} accessible>
            {PAGES.map((p, i) => (
              <View key={p.key} style={[styles.dot, i === index && styles.dotActive]} />
            ))}
          </View>
          <Button label={last ? 'Create a profile for your child' : 'Next'} onPress={next} />
          {!last ? <Button label="Skip" variant="ghost" onPress={() => router.push('/child-profile')} /> : null}
        </View>
      }
    >
      <FlatList
        ref={listRef}
        data={PAGES}
        keyExtractor={(p) => p.key}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        getItemLayout={(_d, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item }) => (
          <View style={[styles.page, { width }]}>
            <Illustration name={item.illustration} size={180} />
            <Text variant="title1" align="center" accessibilityRole="header">
              {item.title}
            </Text>
            <Text variant="body" color="inkSoft" align="center" style={styles.body}>
              {item.body}
            </Text>
          </View>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xxl, gap: spacing.lg },
  body: { maxWidth: 340 },
  footer: { gap: spacing.xs },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xs, paddingBottom: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: radii.full, backgroundColor: colors.sand },
  dotActive: { width: 22, backgroundColor: colors.moss },
});

import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type ListViewToken,
} from 'react-native';
import { Button } from '@/components/Button';
import { Illustration, type IllustrationName } from '@/components/Illustration';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { CONTENT_MAX_WIDTH } from '@/hooks/useLayout';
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
  // Each page is exactly as wide as the list itself. On desktop web the Screen is a centred
  // column narrower than the window, so the window width would overflow and clip the slide.
  const { width: windowWidth } = useWindowDimensions();
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const width = measuredWidth || Math.min(windowWidth, CONTENT_MAX_WIDTH);
  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== measuredWidth) setMeasuredWidth(w);
  };
  const [index, setIndex] = useState(0);
  const listRef = useRef<FlatList<Page>>(null);
  // Keep the current page in view when the width changes (window resized, device rotated).
  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: index * width, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-align on width changes
  }, [width]);
  // FlatList does not allow onViewableItemsChanged to change between renders, so keep it stable.
  const onViewable = useCallback(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const first = viewableItems[0];
    if (first?.index != null) setIndex(first.index);
  }, []);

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
        onLayout={onLayout}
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

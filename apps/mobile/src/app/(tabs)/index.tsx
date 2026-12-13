import Feather from '@expo/vector-icons/Feather';
import { formatLongDate, formatMonthLabel, formatShortDate, type HomeSummaryDto, type MemorySummaryDto } from '@little-moments/shared';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { childrenApi } from '@/api/children';
import { queryKeys } from '@/api/queryKeys';
import { Avatar } from '@/components/Avatar';
import { openCapture } from '@/components/BottomTabBar';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Glass } from '@/components/Glass';
import { LoadingState } from '@/components/LoadingState';
import { MediaThumb } from '@/components/MediaThumb';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { ageSentence, greetingFor } from '@/features/children/copy';
import { useActiveChild } from '@/features/children/hooks';
import { useLayout } from '@/hooks/useLayout';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useAmbientFromMemories } from '@/stores/ambientStore';
import { colors, minTouch, motion, radii, spacing } from '@/theme';

/** Number of recent memories shown on Home; the rest live on the Timeline. */
const RECENT_LIMIT = 4;

function monthOverview(stats: HomeSummaryDto['monthStats']): string {
  const monthName = formatMonthLabel(stats.month).split(' ')[0];
  const parts = [`${stats.memories} ${stats.memories === 1 ? 'memory' : 'memories'}`];
  if (stats.photos) parts.push(`${stats.photos} ${stats.photos === 1 ? 'photo' : 'photos'}`);
  if (stats.videos) parts.push(`${stats.videos} ${stats.videos === 1 ? 'video' : 'videos'}`);
  if (stats.audio) parts.push(`${stats.audio} ${stats.audio === 1 ? 'voice note' : 'voice notes'}`);
  return `${monthName} so far · ${parts.join(' · ')}`;
}

const openMemory = (m: MemorySummaryDto) => router.push({ pathname: '/memory/[id]', params: { id: m.id } });

function SectionHead({ title, subtitle, action, onAction }: { title: string; subtitle?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionHead}>
      <View style={styles.flex}>
        <Text variant="title3" accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" color="mist">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {action && onAction ? (
        <Pressable accessibilityRole="link" accessibilityLabel={action} onPress={onAction} hitSlop={10} style={styles.sectionLink}>
          <Text variant="callout" color="mossDeep">
            {action}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** One calm prompt that opens capture; replaces the row of four capture tiles. */
function CapturePrompt({ message }: { message?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={message ?? 'Capture a moment'}
      accessibilityHint="Opens the capture screen"
      onPress={() => openCapture()}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Glass style={styles.prompt}>
        <View style={styles.flex}>
          <Text variant="callout" numberOfLines={2}>
            {message ?? 'What made today special?'}
          </Text>
          <Text variant="caption" color="mist">
            A photo, video, voice note or words
          </Text>
        </View>
        <View style={styles.promptIcon}>
          <Feather name="plus" size={20} color={colors.white} />
        </View>
      </Glass>
    </Pressable>
  );
}

/** "On this day" / memory of the day as a single compact row. */
function FeaturedMemory({ memory }: { memory: MemorySummaryDto }) {
  const date = formatLongDate(memory.occurredAt);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[memory.title ?? 'Untitled memory', date].join(', ')}
      accessibilityHint="Opens this memory"
      onPress={() => openMemory(memory)}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Glass style={styles.featured}>
        {memory.cover ? (
          <MediaThumb asset={memory.cover} style={styles.featuredThumb} radius={radii.md} />
        ) : (
          <View style={[styles.featuredThumb, styles.noCover]}>
            <Feather name="feather" size={22} color={colors.mossDeep} />
          </View>
        )}
        <View style={styles.featuredText}>
          <Text variant="caption" color="mist">
            {date}
          </Text>
          <Text variant="title3" numberOfLines={2}>
            {memory.title ?? 'A little moment'}
          </Text>
          {memory.excerpt ? (
            <Text variant="callout" color="inkSoft" numberOfLines={2}>
              {memory.excerpt}
            </Text>
          ) : null}
        </View>
      </Glass>
    </Pressable>
  );
}

/** Square tile for the "Recently" grid. */
function RecentTile({ memory, size }: { memory: MemorySummaryDto; size: number }) {
  const date = formatShortDate(memory.occurredAt);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[memory.title ?? 'Untitled memory', date].join(', ')}
      accessibilityHint="Opens this memory"
      onPress={() => openMemory(memory)}
      style={({ pressed }) => [{ width: size }, styles.tile, pressed && styles.pressed]}
    >
      {memory.cover ? (
        <MediaThumb asset={memory.cover} style={{ width: size, height: size }} radius={radii.md} />
      ) : (
        <Glass style={[styles.tileText, { width: size, height: size }]} flat>
          <Feather name="feather" size={16} color={colors.mossDeep} />
          <Text variant="callout" color="inkSoft" numberOfLines={5}>
            {memory.excerpt ?? memory.title ?? 'A little moment'}
          </Text>
        </Glass>
      )}
      <View style={styles.tileCaption}>
        <Text variant="callout" numberOfLines={1}>
          {memory.title ?? 'A little moment'}
        </Text>
        <Text variant="caption" color="mist" numberOfLines={1}>
          {date}
        </Text>
      </View>
    </Pressable>
  );
}

export default function HomeScreen() {
  const { child, isLoading: childLoading } = useActiveChild();
  const reduceMotion = useReducedMotion();
  const { desktop, contentWidth } = useLayout();
  const home = useQuery({
    queryKey: queryKeys.home(child?.id ?? 'none'),
    queryFn: () => childrenApi.home(child!.id),
    enabled: !!child,
  });
  useAmbientFromMemories(home.data?.recentMemories);

  if (!child) {
    return (
      <Screen>
        {childLoading ? <LoadingState variant="cards" /> : <ErrorState title="We couldn’t open the journal" onRetry={() => router.replace('/')} />}
      </Screen>
    );
  }

  const data = home.data;
  const enter = (i: number) => (reduceMotion ? undefined : FadeInDown.duration(motion.slow).delay(i * 60));
  const columns = desktop ? 4 : 2;
  const tile = Math.floor((contentWidth - spacing.gutter * 2 - spacing.sm * (columns - 1)) / columns);
  const featured = data?.memoryOfTheDay?.memory;
  // Don't repeat the featured memory in the grid.
  const others = (data?.recentMemories ?? []).filter((m) => m.id !== featured?.id).slice(0, RECENT_LIMIT);
  // Keep the phone grid even (no lone tile on the last row) once there is more than one row.
  const recent = others.length > columns && others.length % columns ? others.slice(0, others.length - (others.length % columns)) : others;

  return (
    <Screen refreshing={home.isRefetching} onRefresh={() => void home.refetch()} contentStyle={styles.content}>
      <Animated.View entering={enter(0)} style={styles.hero}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Edit ${child.name}'s profile`}
          onPress={() => router.push({ pathname: '/child/[id]/edit', params: { id: child.id } })}
        >
          <Avatar name={child.name} uri={child.avatarThumbnailUrl ?? child.avatarUrl} cacheKey={`${child.id}:avatar`} size={56} />
        </Pressable>
        <View style={styles.flex}>
          <Text variant="caption" color="mist">
            {greetingFor()}
          </Text>
          <Text variant="title1" accessibilityRole="header" numberOfLines={1}>
            {child.nickname || child.name}
          </Text>
        </View>
        {data && data.totalMemories > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Open the gallery" onPress={() => router.push('/gallery')} hitSlop={6} style={({ pressed }) => pressed && styles.pressed}>
            <Glass style={styles.iconButton} interactive>
              <Feather name="grid" size={19} color={colors.ink} />
            </Glass>
          </Pressable>
        ) : null}
      </Animated.View>

      <Animated.View entering={enter(1)}>
        <Text variant="story" color="inkSoft">
          {ageSentence(child.name, child.dateOfBirth)}
        </Text>
      </Animated.View>

      {home.isPending ? (
        <LoadingState variant="cards" label="Opening the journal" />
      ) : home.isError ? (
        <ErrorState error={home.error} onRetry={() => void home.refetch()} compact />
      ) : data && data.totalMemories === 0 ? (
        <EmptyState
          illustration="journal"
          title="Your first little moment is waiting"
          message="Capture a photo, a sound, or a few words about today."
          actionLabel="Capture a moment"
          onAction={() => openCapture()}
        />
      ) : data ? (
        <>
          <Animated.View entering={enter(2)}>
            <CapturePrompt message={data.suggestions[0]?.message} />
          </Animated.View>

          {featured ? (
            <Animated.View entering={enter(3)} style={styles.section}>
              <SectionHead title={data.memoryOfTheDay?.label || 'Memory of the day'} />
              <FeaturedMemory memory={featured} />
            </Animated.View>
          ) : null}

          {recent.length > 0 ? (
            <Animated.View entering={enter(4)} style={styles.section}>
              <SectionHead title="Recently" subtitle={monthOverview(data.monthStats)} action="See all" onAction={() => router.navigate('/timeline')} />
              <View style={styles.grid}>
                {recent.map((m) => (
                  <RecentTile key={m.id} memory={m} size={tile} />
                ))}
              </View>
            </Animated.View>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const ICON_BUTTON = 44;
const PROMPT_ICON = 40;

const styles = StyleSheet.create({
  content: { gap: spacing.lg, paddingTop: spacing.lg },
  flex: { flex: 1 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: -spacing.sm },
  iconButton: { width: ICON_BUTTON, height: ICON_BUTTON, borderRadius: ICON_BUTTON / 2, alignItems: 'center', justifyContent: 'center' },
  prompt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    borderRadius: radii.lg,
    minHeight: minTouch + 20,
  },
  promptIcon: {
    width: PROMPT_ICON,
    height: PROMPT_ICON,
    borderRadius: PROMPT_ICON / 2,
    backgroundColor: colors.moss,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: { gap: spacing.sm, marginTop: spacing.xs },
  sectionHead: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  sectionLink: { minHeight: minTouch, justifyContent: 'flex-end', paddingBottom: 2 },
  featured: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.xs, borderRadius: radii.lg },
  featuredThumb: { width: 96, height: 96 },
  noCover: { borderRadius: radii.md, backgroundColor: colors.glassHighlight, alignItems: 'center', justifyContent: 'center' },
  featuredText: { flex: 1, gap: 2, paddingRight: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, rowGap: spacing.md },
  tile: { gap: spacing.xs },
  tileText: { borderRadius: radii.md, padding: spacing.sm, gap: spacing.xs },
  tileCaption: { gap: 0, paddingHorizontal: 2 },
});

import {
  DEFAULT_PAGE_SIZE,
  daysInMonth,
  formatMonthLabel,
  tagDisplayName,
  tagSlug,
  type MemoryTypeFilter,
} from '@little-moments/shared';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useAmbientFromMemories } from '@/stores/ambientStore';
import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { memoriesApi } from '@/api/memories';
import { queryKeys, type TimelineFilters } from '@/api/queryKeys';
import { BackdropScope } from '@/components/BackdropScope';
import { openCapture } from '@/components/BottomTabBar';
import { useTabBarInset } from '@/components/tabBarInset';
import { CONTENT_MAX_WIDTH, useIsDesktop } from '@/hooks/useLayout';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { FilterBar, type FilterOption } from '@/components/FilterBar';
import { IconButton } from '@/components/IconButton';
import { ListRow } from '@/components/ListRow';
import { LoadingState } from '@/components/LoadingState';
import { Sheet } from '@/components/Sheet';
import { TagChip } from '@/components/TagChip';
import { Text } from '@/components/Text';
import { TimelineItem } from '@/components/TimelineItem';
import { useActiveChild } from '@/features/children/hooks';
import { buildRows } from '@/features/memories/timelineRows';
import { colors, radii, spacing } from '@/theme';

type FilterValue = 'all' | `type:${MemoryTypeFilter}` | `tag:${string}`;

const TYPE_OPTIONS: FilterOption<FilterValue>[] = [
  { value: 'all', label: 'All' },
  { value: 'type:photo', label: 'Photos' },
  { value: 'type:video', label: 'Videos' },
  { value: 'type:audio', label: 'Audio' },
  { value: 'type:text', label: 'Written' },
];

function toFilters(value: FilterValue, jumpMonth: string | null): TimelineFilters {
  const f: TimelineFilters = {};
  if (value.startsWith('type:')) f.type = value.slice(5) as MemoryTypeFilter;
  if (value.startsWith('tag:')) f.tag = value.slice(4);
  if (jumpMonth) {
    const [y, m] = jumpMonth.split('-').map(Number);
    if (y && m) f.to = `${jumpMonth}-${String(daysInMonth(y, m)).padStart(2, '0')}`;
  }
  return f;
}

export default function TimelineScreen() {
  const insets = useSafeAreaInsets();
  const tabInset = useTabBarInset();
  const desktop = useIsDesktop();
  const { child } = useActiveChild();
  const childId = child?.id ?? '';
  const [filter, setFilter] = useState<FilterValue>('all');
  const [jumpMonth, setJumpMonth] = useState<string | null>(null);
  const [monthSheet, setMonthSheet] = useState(false);
  const filters = useMemo(() => toFilters(filter, jumpMonth), [filter, jumpMonth]);

  const tags = useQuery({ queryKey: queryKeys.tags(childId), queryFn: () => memoriesApi.tags(childId), enabled: !!childId });
  const months = useQuery({
    queryKey: queryKeys.months(childId),
    queryFn: () => memoriesApi.months(childId),
    enabled: !!childId && monthSheet,
  });

  const list = useInfiniteQuery({
    queryKey: queryKeys.timeline(childId, filters),
    queryFn: ({ pageParam }) => memoriesApi.list(childId, { ...filters, cursor: pageParam, limit: DEFAULT_PAGE_SIZE }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: !!childId,
  });

  const options = useMemo<FilterOption<FilterValue>[]>(() => {
    const seen = new Set<string>();
    const tagOptions: FilterOption<FilterValue>[] = [];
    for (const t of tags.data?.custom ?? []) {
      if (seen.has(t.slug)) continue;
      seen.add(t.slug);
      tagOptions.push({ value: `tag:${t.slug}`, label: `#${t.name}` });
    }
    for (const name of tags.data?.suggested ?? []) {
      const slug = tagSlug(name);
      if (!slug || seen.has(slug)) continue;
      seen.add(slug);
      tagOptions.push({ value: `tag:${slug}`, label: `#${tagDisplayName(name)}` });
    }
    return [...TYPE_OPTIONS, ...tagOptions];
  }, [tags.data]);

  const memories = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data]);
  useAmbientFromMemories(list.data ? memories : undefined);
  const rows = useMemo(() => buildRows(memories), [memories]);
  const stickyIndices = useMemo(
    () => rows.reduce<number[]>((acc, r, i) => (r.kind === 'header' ? [...acc, i] : acc), []),
    [rows],
  );

  const filtered = filter !== 'all' || !!jumpMonth;

  const header = (
    <View style={[styles.top, { paddingTop: insets.top + spacing.xs }]}>
      <View style={styles.titleRow}>
        <Text variant="title1" accessibilityRole="header">
          {child ? `${child.name}’s story` : 'Timeline'}
        </Text>
        <IconButton icon="calendar" label="Jump to a month" color="inkSoft" onPress={() => setMonthSheet(true)} />
      </View>
      <View style={styles.filters}>
        <FilterBar options={options} value={filter} onChange={setFilter} accessibilityLabel="Filter memories" />
      </View>
      {jumpMonth ? (
        <View style={styles.jumpChip}>
          <TagChip label={`From ${formatMonthLabel(jumpMonth)} and earlier  ×`} selected onPress={() => setJumpMonth(null)} />
        </View>
      ) : null}
    </View>
  );

  let body: ReactNode;
  if (!child || list.isPending) {
    body = <LoadingState variant="list" label="Loading your timeline" />;
  } else if (list.isError) {
    body = <ErrorState error={list.error} onRetry={() => void list.refetch()} />;
  } else if (memories.length === 0) {
    body = filtered ? (
      <EmptyState
        illustration="photos"
        title="Nothing here yet"
        message="No memories match this filter. Try another, or show everything."
        actionLabel="Show all memories"
        onAction={() => {
          setFilter('all');
          setJumpMonth(null);
        }}
      />
    ) : (
      <EmptyState
        illustration="journal"
        title="Your timeline begins with one moment"
        message={`Add a photo, a sound or a few words, and ${child.name}’s story will start to unfold here.`}
        actionLabel="Capture a moment"
        onAction={() => openCapture()}
      />
    );
  }

  return (
    <View style={[styles.root, { paddingLeft: tabInset.left }]}>
      <BackdropScope>
      <View style={[styles.flex, desktop && styles.column]}>
      {header}
      {body ?? (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.key}
          stickyHeaderIndices={stickyIndices}
          renderItem={({ item }) =>
            item.kind === 'header' ? (
              <View style={styles.monthHeader}>
                <Text variant="title2" accessibilityRole="header">
                  {item.label}
                </Text>
              </View>
            ) : (
              <TimelineItem
                memory={item.memory}
                showDate={item.showDate}
                onPress={() => router.push({ pathname: '/memory/[id]', params: { id: item.memory.id } })}
              />
            )
          }
          onEndReached={() => {
            if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
          }}
          onEndReachedThreshold={0.6}
          initialNumToRender={6}
          maxToRenderPerBatch={8}
          windowSize={9}
          contentContainerStyle={[styles.listContent, { paddingBottom: tabInset.bottom }]}
          refreshControl={
            <RefreshControl
              refreshing={list.isRefetching && !list.isFetchingNextPage}
              onRefresh={() => void list.refetch()}
              tintColor={colors.moss}
              colors={[colors.moss]}
            />
          }
          ListFooterComponent={
            list.isFetchingNextPage ? (
              <ActivityIndicator color={colors.moss} style={styles.footer} />
            ) : !list.hasNextPage && memories.length > 3 ? (
              <Text variant="caption" color="mist" align="center" style={styles.footer}>
                The very beginning of {child?.name}’s story.
              </Text>
            ) : undefined
          }
        />
      )}

      </View>
      <Sheet visible={monthSheet} onClose={() => setMonthSheet(false)} title="Jump to a month">
        {months.isPending ? (
          <LoadingState variant="list" />
        ) : months.isError ? (
          <ErrorState error={months.error} onRetry={() => void months.refetch()} compact />
        ) : (months.data ?? []).length === 0 ? (
          <Text variant="body" color="inkSoft" style={styles.sheetEmpty}>
            Once you’ve saved a few memories, you can jump between months here.
          </Text>
        ) : (
          <View style={styles.monthCard}>
            {(months.data ?? []).map((m) => (
              <ListRow
                key={m.month}
                label={formatMonthLabel(m.month)}
                value={`${m.count} ${m.count === 1 ? 'memory' : 'memories'}`}
                onPress={() => {
                  setJumpMonth(m.month);
                  setMonthSheet(false);
                }}
              />
            ))}
          </View>
        )}
      </Sheet>
      </BackdropScope>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ivory },
  flex: { flex: 1 },
  column: { width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
  top: { backgroundColor: colors.chrome, gap: spacing.xxs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.sand },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: spacing.gutter,
    paddingRight: spacing.xs,
  },
  filters: { marginBottom: spacing.xs },
  jumpChip: { paddingHorizontal: spacing.gutter, paddingBottom: spacing.xs, flexDirection: 'row' },
  monthHeader: {
    backgroundColor: colors.chrome,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  listContent: { paddingBottom: spacing.huge },
  footer: { paddingVertical: spacing.xl },
  monthCard: { backgroundColor: colors.glassStrong, borderRadius: radii.md, overflow: 'hidden' },
  sheetEmpty: { paddingVertical: spacing.lg },
});

import { formatMonthLabel, monthKey, type GalleryItemDto, type MediaKind } from '@little-moments/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { mediaApi } from '@/api/media';
import { queryKeys } from '@/api/queryKeys';
import { BackdropScope } from '@/components/BackdropScope';
import { CONTENT_MAX_WIDTH, useLayout } from '@/hooks/useLayout';
import { openCapture } from '@/components/BottomTabBar';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { FilterBar, type FilterOption } from '@/components/FilterBar';
import { LoadingState } from '@/components/LoadingState';
import { MediaThumb } from '@/components/MediaThumb';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Text } from '@/components/Text';
import { useActiveChild } from '@/features/children/hooks';
import { colors, radii, spacing } from '@/theme';

type KindFilter = 'ALL' | MediaKind;
/** Grid columns: 3 on phones, 5 on desktop. */
const COLUMNS_PHONE = 3;
const COLUMNS_DESKTOP = 5;
const GAP = 4;

const OPTIONS: FilterOption<KindFilter>[] = [
  { value: 'ALL', label: 'All' },
  { value: 'PHOTO', label: 'Photos' },
  { value: 'VIDEO', label: 'Videos' },
  { value: 'AUDIO', label: 'Audio' },
];

type Row = { kind: 'header'; key: string; label: string } | { kind: 'row'; key: string; items: GalleryItemDto[] };

function buildRows(items: GalleryItemDto[], columns: number): Row[] {
  const rows: Row[] = [];
  let month = '';
  let bucket: GalleryItemDto[] = [];
  const flush = () => {
    if (bucket.length) rows.push({ kind: 'row', key: `r-${bucket[0]?.asset.id}`, items: bucket });
    bucket = [];
  };
  for (const item of items) {
    const m = monthKey(item.occurredAt);
    if (m !== month) {
      flush();
      month = m;
      rows.push({ kind: 'header', key: `h-${m}`, label: formatMonthLabel(m) });
    }
    bucket.push(item);
    if (bucket.length === columns) flush();
  }
  flush();
  return rows;
}

export default function GalleryScreen() {
  const insets = useSafeAreaInsets();
  const { contentWidth: width, desktop } = useLayout();
  const columns = desktop ? COLUMNS_DESKTOP : COLUMNS_PHONE;
  const { child } = useActiveChild();
  const childId = child?.id ?? '';
  const [kind, setKind] = useState<KindFilter>('ALL');
  const kindParam = kind === 'ALL' ? undefined : kind;

  const query = useInfiniteQuery({
    queryKey: queryKeys.gallery(childId, kindParam),
    queryFn: ({ pageParam }) => mediaApi.gallery(childId, { kind: kindParam, cursor: pageParam, limit: 30 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: !!childId,
  });

  const items = useMemo(() => query.data?.pages.flatMap((p) => p.items) ?? [], [query.data]);
  const rows = useMemo(() => buildRows(items, columns), [items, columns]);
  const tile = (width - spacing.gutter * 2 - GAP * (columns - 1)) / columns;

  const emptyCopy: Record<KindFilter, string> = {
    ALL: 'Photos, videos and voice notes you add to memories will gather here.',
    PHOTO: 'No photos yet.',
    VIDEO: 'No videos yet.',
    AUDIO: 'No voice notes yet.',
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <BackdropScope>
      <View style={[styles.flex, desktop && styles.column]}>
      <ScreenHeader title="Gallery" />
      <FilterBar options={OPTIONS} value={kind} onChange={setKind} accessibilityLabel="Filter by type" />
      {!child || query.isPending ? (
        <LoadingState variant="grid" label="Loading gallery" />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          illustration="photos"
          title="Nothing here yet"
          message={emptyCopy[kind]}
          actionLabel="Capture a moment"
          onAction={() => openCapture(kind === 'AUDIO' ? 'audio' : kind === 'VIDEO' ? 'video' : 'photo')}
        />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.key}
          contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxl }}
          renderItem={({ item }) =>
            item.kind === 'header' ? (
              <Text variant="title3" style={styles.header} accessibilityRole="header">
                {item.label}
              </Text>
            ) : (
              <View style={styles.row}>
                {item.items.map((g) => (
                  <Pressable
                    key={g.asset.id}
                    accessibilityRole="imagebutton"
                    accessibilityLabel={`${g.asset.kind === 'PHOTO' ? 'Photo' : g.asset.kind === 'VIDEO' ? 'Video' : 'Voice note'} from ${g.memoryTitle ?? 'a memory'}`}
                    accessibilityHint="Opens the memory"
                    onPress={() => router.push({ pathname: '/memory/[id]', params: { id: g.memoryId } })}
                  >
                    <MediaThumb asset={g.asset} style={{ width: tile, height: tile }} radius={radii.sm} />
                  </Pressable>
                ))}
              </View>
            )
          }
          onEndReached={() => {
            if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
          }}
          onEndReachedThreshold={0.7}
          initialNumToRender={8}
          windowSize={9}
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching && !query.isFetchingNextPage}
              onRefresh={() => void query.refetch()}
              tintColor={colors.moss}
              colors={[colors.moss]}
            />
          }
          ListFooterComponent={query.isFetchingNextPage ? <ActivityIndicator color={colors.moss} style={styles.footer} /> : undefined}
        />
      )}
      </View>
      </BackdropScope>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ivory },
  flex: { flex: 1 },
  column: { width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
  header: { paddingHorizontal: spacing.gutter, paddingTop: spacing.lg, paddingBottom: spacing.xs },
  row: { flexDirection: 'row', gap: GAP, paddingHorizontal: spacing.gutter, marginBottom: GAP },
  footer: { paddingVertical: spacing.xl },
});

import Feather from '@expo/vector-icons/Feather';
import { formatLongDate, type MediaAssetDto, type MemoryDto } from '@little-moments/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useLayout } from '@/hooks/useLayout';
import Animated, { FadeIn } from 'react-native-reanimated';
import { errorMessage } from '@/api/errors';
import { memoriesApi } from '@/api/memories';
import { queryKeys } from '@/api/queryKeys';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorState } from '@/components/ErrorState';
import { IconButton } from '@/components/IconButton';
import { ListRow } from '@/components/ListRow';
import { LoadingState } from '@/components/LoadingState';
import { MediaThumb } from '@/components/MediaThumb';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Sheet } from '@/components/Sheet';
import { TagChip } from '@/components/TagChip';
import { Text } from '@/components/Text';
import { AudioPlayerCard } from '@/features/media/AudioPlayerCard';
import { downloadAndShare } from '@/features/media/download';
import { MediaViewer } from '@/features/media/MediaViewer';
import { invalidateChildMemories } from '@/features/memories/invalidate';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { toast } from '@/stores/uiStore';
import { colors, motion, radii, spacing } from '@/theme';

const SETTLED = new Set(['READY', 'FAILED', 'REJECTED']);

function isProcessing(memory: MemoryDto | undefined): boolean {
  return !!memory?.attachments.some((a) => !SETTLED.has(a.status));
}

const KIND_LABEL = { PHOTO: 'Photo', VIDEO: 'Video', AUDIO: 'Voice note' } as const;

export default function MemoryDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const reduceMotion = useReducedMotion();
  const { contentWidth: width, desktop } = useLayout();
  const memory = useQuery({
    queryKey: queryKeys.memory(id),
    queryFn: () => memoriesApi.get(id),
    enabled: !!id,
    // Gently poll while attachments are still being prepared.
    refetchInterval: (query) => (isProcessing(query.state.data) ? 4000 : false),
  });
  const [actionsOpen, setActionsOpen] = useState(false);
  const [saveListOpen, setSaveListOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const header = (
    <ScreenHeader
      right={
        memory.data ? (
          <IconButton icon="more-horizontal" label="Memory options" onPress={() => setActionsOpen(true)} />
        ) : undefined
      }
    />
  );

  if (memory.isPending) {
    return (
      <Screen header={header}>
        <LoadingState variant="detail" label="Opening memory" />
      </Screen>
    );
  }
  if (memory.isError) {
    return (
      <Screen header={header}>
        <ErrorState error={memory.error} title="This memory didn’t open" onRetry={() => void memory.refetch()} />
      </Screen>
    );
  }

  const m = memory.data;
  const visual = m.attachments.filter((a) => a.kind !== 'AUDIO');
  const audio = m.attachments.filter((a) => a.kind === 'AUDIO');
  const name = m.title?.trim() ? `“${m.title.trim()}”` : 'this memory';

  const save = async (asset: MediaAssetDto) => {
    setSavingId(asset.id);
    try {
      await downloadAndShare(asset);
    } catch (e) {
      toast(errorMessage(e, 'We couldn’t prepare that file. Please try again.'), 'error');
    } finally {
      setSavingId(null);
    }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await memoriesApi.remove(m.id);
      qc.removeQueries({ queryKey: queryKeys.memory(m.id) });
      void invalidateChildMemories(m.childId);
      setConfirmDelete(false);
      toast('The memory has been deleted.');
      if (router.canGoBack()) router.back();
      else router.replace('/');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setDeleting(false);
    }
  };

  // Matches the Screen's horizontal padding (wider on desktop).
  const gutter = desktop ? spacing.xxl : spacing.gutter;
  const gridSize = (width - gutter * 2 - spacing.xs) / 2;

  return (
    <Screen header={header} refreshing={memory.isRefetching} onRefresh={() => void memory.refetch()}>
      <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(motion.normal)} style={styles.content}>
        <View style={styles.head}>
          <Text variant="overline" color="mist">
            {formatLongDate(m.occurredAt)}
          </Text>
          {m.title ? (
            <Text variant="title1" accessibilityRole="header">
              {m.title}
            </Text>
          ) : null}
        </View>

        {visual.length === 1 && visual[0] ? (
          <Pressable accessibilityRole="imagebutton" accessibilityLabel={`Open ${KIND_LABEL[visual[0].kind].toLowerCase()}`} onPress={() => setViewerIndex(0)}>
            <MediaThumb asset={visual[0]} style={styles.hero} preferOriginal />
          </Pressable>
        ) : visual.length > 1 ? (
          <View style={styles.grid}>
            {visual.map((a, i) => (
              <Pressable
                key={a.id}
                accessibilityRole="imagebutton"
                accessibilityLabel={`Open ${KIND_LABEL[a.kind].toLowerCase()} ${i + 1} of ${visual.length}`}
                onPress={() => setViewerIndex(i)}
              >
                <MediaThumb asset={a} style={{ width: gridSize, height: gridSize }} radius={radii.md} />
              </Pressable>
            ))}
          </View>
        ) : null}

        {m.story ? (
          <Text variant="story" selectable>
            {m.story}
          </Text>
        ) : null}

        {audio.map((a, i) =>
          a.url ? (
            <AudioPlayerCard key={a.id} url={a.url} durationMs={a.durationMs} label={audio.length > 1 ? `Voice note ${i + 1}` : 'Voice note'} />
          ) : (
            <View key={a.id} style={styles.preparing}>
              <Feather name="mic" size={18} color={colors.mist} />
              <Text variant="callout" color="mist">
                Preparing this voice note…
              </Text>
            </View>
          ),
        )}

        {isProcessing(m) ? (
          <Text variant="caption" color="mist">
            Some attachments are still being prepared. They’ll appear here in a moment.
          </Text>
        ) : null}

        {m.tags.length > 0 ? (
          <View style={styles.tags}>
            {m.tags.map((t) => (
              <TagChip key={t.id} label={t.name} />
            ))}
          </View>
        ) : null}

        <View style={styles.meta}>
          {m.location ? (
            <View style={styles.metaRow}>
              <Feather name="map-pin" size={16} color={colors.mist} />
              <Text variant="callout" color="inkSoft">
                {m.location.name}
              </Text>
            </View>
          ) : null}
          <View style={styles.metaRow}>
            <Feather name="feather" size={16} color={colors.mist} />
            <Text variant="callout" color="inkSoft">
              Written by {m.author.name}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Feather name="lock" size={16} color={colors.mist} />
            <Text variant="callout" color="inkSoft">
              {m.visibility === 'PRIVATE' ? 'Private' : 'Shared with family'}
            </Text>
          </View>
        </View>
      </Animated.View>

      {viewerIndex !== null ? (
        <MediaViewer
          key={viewerIndex}
          items={visual}
          initialIndex={viewerIndex}
          visible
          onClose={() => setViewerIndex(null)}
          onSave={(asset) => void save(asset)}
        />
      ) : null}

      <Sheet visible={actionsOpen} onClose={() => setActionsOpen(false)} title="Memory">
        <View style={styles.sheetCard}>
          {m.canEdit ? (
            <ListRow
              icon="edit-2"
              label="Edit"
              onPress={() => {
                setActionsOpen(false);
                router.push({ pathname: '/memory/edit/[id]', params: { id: m.id } });
              }}
            />
          ) : null}
          {m.attachments.length > 0 ? (
            <ListRow
              icon="download"
              label="Save media"
              description="Save to your device or share"
              onPress={() => {
                setActionsOpen(false);
                if (m.attachments.length === 1 && m.attachments[0]) void save(m.attachments[0]);
                else setSaveListOpen(true);
              }}
            />
          ) : null}
          {m.canEdit ? (
            <ListRow
              icon="trash-2"
              label="Delete memory"
              tone="danger"
              chevron={false}
              onPress={() => {
                setActionsOpen(false);
                setConfirmDelete(true);
              }}
            />
          ) : null}
        </View>
      </Sheet>

      <Sheet visible={saveListOpen} onClose={() => setSaveListOpen(false)} title="Save media">
        <View style={styles.sheetCard}>
          {m.attachments.map((a, i) => (
            <ListRow
              key={a.id}
              icon={a.kind === 'PHOTO' ? 'image' : a.kind === 'VIDEO' ? 'video' : 'mic'}
              label={`${KIND_LABEL[a.kind]} ${i + 1}`}
              value={savingId === a.id ? 'Preparing…' : undefined}
              onPress={() => void save(a)}
            />
          ))}
        </View>
      </Sheet>

      <ConfirmDialog
        visible={confirmDelete}
        title={`Delete ${name}?`}
        message={`This memory from ${formatLongDate(m.occurredAt)}${m.attachments.length ? ` and its ${m.attachments.length} attachment${m.attachments.length === 1 ? '' : 's'}` : ''} will be removed from the journal.`}
        confirmLabel="Delete memory"
        cancelLabel="Keep it"
        destructive
        loading={deleting}
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg, paddingTop: spacing.xs },
  head: { gap: spacing.xs },
  hero: { width: '100%', aspectRatio: 4 / 5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  preparing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.cream,
    borderRadius: radii.lg,
    padding: spacing.md,
  },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  meta: { gap: spacing.xs, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.sand },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  sheetCard: { backgroundColor: colors.cream, borderRadius: radii.md, overflow: 'hidden' },
});

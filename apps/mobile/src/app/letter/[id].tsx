import Feather from '@expo/vector-icons/Feather';
import { formatLongDate, type MediaAssetDto } from '@little-moments/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { errorMessage } from '@/api/errors';
import { lettersApi } from '@/api/letters';
import { queryKeys } from '@/api/queryKeys';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorState } from '@/components/ErrorState';
import { Glass } from '@/components/Glass';
import { IconButton } from '@/components/IconButton';
import { ListRow } from '@/components/ListRow';
import { LoadingState } from '@/components/LoadingState';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Sheet } from '@/components/Sheet';
import { TagChip } from '@/components/TagChip';
import { Text } from '@/components/Text';
import { useActiveChild } from '@/features/children/hooks';
import { invalidateLetters } from '@/features/letters/invalidate';
import { opensLabel, timeUntil } from '@/features/letters/unlock';
import { AttachmentGallery } from '@/features/media/AttachmentGallery';
import { downloadAndShare } from '@/features/media/download';
import { useLayout } from '@/hooks/useLayout';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { toast } from '@/stores/uiStore';
import { colors, motion, radii, spacing } from '@/theme';

export default function LetterScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const reduceMotion = useReducedMotion();
  const { contentWidth, desktop } = useLayout();
  const { children } = useActiveChild();
  const letter = useQuery({ queryKey: queryKeys.letter(id), queryFn: () => lettersApi.get(id), enabled: !!id });
  // A sealed letter stays closed on screen until its author deliberately chooses to read it.
  const [revealed, setRevealed] = useState(false);
  const [confirmRead, setConfirmRead] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const header = (
    <ScreenHeader
      right={letter.data?.canEdit ? <IconButton icon="more-horizontal" label="Letter options" onPress={() => setActionsOpen(true)} /> : undefined}
    />
  );

  if (letter.isPending) {
    return (
      <Screen header={header}>
        <LoadingState variant="detail" label="Opening letter" />
      </Screen>
    );
  }
  if (letter.isError) {
    return (
      <Screen header={header}>
        <ErrorState error={letter.error} title="This letter didn’t open" onRetry={() => void letter.refetch()} />
      </Screen>
    );
  }

  const l = letter.data;
  const childName = children.find((c) => c.id === l.childId)?.name ?? 'your child';
  const opens = opensLabel(l.unlock, childName);
  const until = l.unlock.opensOn ? timeUntil(l.unlock.opensOn) : null;
  const showEnvelope = l.sealed && !revealed;
  const gutter = desktop ? spacing.xxl : spacing.gutter;

  const save = async (asset: MediaAssetDto) => {
    try {
      await downloadAndShare(asset);
    } catch (e) {
      toast(errorMessage(e, 'We couldn’t prepare that file. Please try again.'), 'error');
    }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await lettersApi.remove(l.id);
      qc.removeQueries({ queryKey: queryKeys.letter(l.id) });
      void invalidateLetters(l.childId);
      setConfirmDelete(false);
      toast('The letter has been deleted.');
      if (router.canGoBack()) router.back();
      else router.replace('/letters');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Screen header={header} refreshing={letter.isRefetching} onRefresh={() => void letter.refetch()}>
      {showEnvelope ? (
        <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(motion.normal)} style={styles.envelopeWrap}>
          <Glass style={styles.envelope}>
            <View style={styles.waxSeal}>
              <Feather name="lock" size={30} color={colors.ivory} />
            </View>
            <Text variant="overline" color="mist" align="center">
              Sealed for {childName}
            </Text>
            <Text variant="title1" align="center" accessibilityRole="header">
              {l.title}
            </Text>
            <Text variant="body" color="inkSoft" align="center">
              Opens on {opens}
              {until ? ` — ${until}.` : '.'}
            </Text>
            <Text variant="caption" color="mist" align="center">
              Written {formatLongDate(l.writtenAt)}
            </Text>
            <View style={styles.envelopeActions}>
              <Button label="Read it now" icon="eye" variant="secondary" onPress={() => setConfirmRead(true)} testID="read-sealed" />
            </View>
          </Glass>
        </Animated.View>
      ) : (
        <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(motion.normal)} style={styles.content}>
          {l.sealed ? (
            <View style={styles.banner}>
              <Feather name="lock" size={16} color={colors.peach} />
              <Text variant="callout" color="inkSoft" style={styles.bannerText}>
                Still sealed for {childName} until {opens}. Only you are reading it now.
              </Text>
            </View>
          ) : null}
          <Glass style={styles.paper} strong>
            <View style={styles.head}>
              <Text variant="overline" color="mist">
                Written {formatLongDate(l.writtenAt)}
              </Text>
              <Text variant="title1" accessibilityRole="header">
                {l.title}
              </Text>
              {l.category ? <TagChip label={l.category} compact /> : null}
            </View>
            <Text variant="story" selectable>
              {l.content}
            </Text>
            <Text variant="caption" color="mist">
              — {l.author.name}
            </Text>
          </Glass>
          {l.attachments.length > 0 ? (
            <AttachmentGallery attachments={l.attachments} width={contentWidth - gutter * 2} onSave={(a) => void save(a)} />
          ) : null}
        </Animated.View>
      )}

      <ConfirmDialog
        visible={confirmRead}
        title="Read this letter now?"
        message={`It’s sealed until ${opens}. Reading it won’t open it for ${childName} — it stays sealed for them until then.`}
        confirmLabel="Read it now"
        cancelLabel="Keep it sealed"
        onCancel={() => setConfirmRead(false)}
        onConfirm={() => {
          setConfirmRead(false);
          setRevealed(true);
        }}
      />

      <Sheet visible={actionsOpen} onClose={() => setActionsOpen(false)} title="Letter">
        <View style={styles.sheetCard}>
          <ListRow
            icon="edit-3"
            label="Edit letter"
            onPress={() => {
              setActionsOpen(false);
              router.push({ pathname: '/letter/edit/[id]', params: { id: l.id } });
            }}
          />
          <ListRow
            icon={l.sealed ? 'clock' : 'lock'}
            label={l.sealed ? 'Change when it opens' : 'Seal this letter'}
            onPress={() => {
              setActionsOpen(false);
              router.push({ pathname: '/letter/edit/[id]', params: { id: l.id } });
            }}
          />
          <ListRow
            icon="trash-2"
            label="Delete letter"
            tone="danger"
            chevron={false}
            onPress={() => {
              setActionsOpen(false);
              setConfirmDelete(true);
            }}
          />
        </View>
      </Sheet>

      <ConfirmDialog
        visible={confirmDelete}
        title={`Delete “${l.title}”?`}
        message="This letter will be removed from the journal. This can’t be undone from the app."
        confirmLabel="Delete letter"
        cancelLabel="Keep it"
        destructive
        loading={deleting}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void remove()}
      />
    </Screen>
  );
}

const SEAL = 72;

const styles = StyleSheet.create({
  content: { gap: spacing.lg, paddingTop: spacing.xs },
  envelopeWrap: { paddingTop: spacing.xxl },
  envelope: { borderRadius: radii.xl, padding: spacing.xl, gap: spacing.sm, alignItems: 'center' },
  waxSeal: {
    width: SEAL,
    height: SEAL,
    borderRadius: SEAL / 2,
    backgroundColor: colors.peach,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  envelopeActions: { alignSelf: 'stretch', marginTop: spacing.md },
  banner: {
    flexDirection: 'row',
    gap: spacing.xs,
    alignItems: 'flex-start',
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.cream,
  },
  bannerText: { flex: 1 },
  paper: { borderRadius: radii.lg, padding: spacing.lg, gap: spacing.md },
  head: { gap: spacing.xxs, alignItems: 'flex-start' },
  sheetCard: { backgroundColor: colors.glass, borderRadius: radii.md, overflow: 'hidden', marginBottom: spacing.sm },
});

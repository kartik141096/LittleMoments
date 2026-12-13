import Feather from '@expo/vector-icons/Feather';
import type { MediaAssetDto } from '@little-moments/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { MediaThumb } from '@/components/MediaThumb';
import { Text } from '@/components/Text';
import { useIsDesktop } from '@/hooks/useLayout';
import { colors, radii, spacing } from '@/theme';
import { AudioPlayerCard } from './AudioPlayerCard';
import { MediaViewer } from './MediaViewer';

const KIND_LABEL = { PHOTO: 'Photo', VIDEO: 'Video', AUDIO: 'Voice note' } as const;

/**
 * Read-only attachments: a hero image (one) or a two-column grid (several) that opens the
 * full-screen viewer, followed by voice-note players.
 */
export function AttachmentGallery({
  attachments,
  width,
  onSave,
}: {
  attachments: MediaAssetDto[];
  /** Width available for the grid (content column minus padding). */
  width: number;
  onSave?: (asset: MediaAssetDto) => void;
}) {
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const desktop = useIsDesktop();
  const visual = attachments.filter((a) => a.kind !== 'AUDIO');
  const audio = attachments.filter((a) => a.kind === 'AUDIO');
  const cell = (width - spacing.xs) / 2;

  return (
    <View style={styles.wrap}>
      {visual.length === 1 && visual[0] ? (
        <Pressable accessibilityRole="imagebutton" accessibilityLabel={`Open ${KIND_LABEL[visual[0].kind].toLowerCase()}`} onPress={() => setViewerIndex(0)}>
          <MediaThumb asset={visual[0]} style={desktop ? styles.heroWide : styles.hero} preferOriginal />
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
              <MediaThumb asset={a} style={{ width: cell, height: cell }} radius={radii.md} />
            </Pressable>
          ))}
        </View>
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

      {viewerIndex !== null ? (
        <MediaViewer
          key={viewerIndex}
          items={visual}
          initialIndex={viewerIndex}
          visible
          onClose={() => setViewerIndex(null)}
          onSave={onSave ? (asset) => onSave(asset) : undefined}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  hero: { width: '100%', aspectRatio: 4 / 5, borderRadius: radii.lg },
  // Wide desktop columns: a landscape crop keeps one photo from filling the screen.
  heroWide: { width: '100%', aspectRatio: 16 / 10, borderRadius: radii.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  preparing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.cream,
  },
});

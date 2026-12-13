import Feather from '@expo/vector-icons/Feather';
import type { MediaAssetDto } from '@little-moments/shared';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { MediaThumb } from '@/components/MediaThumb';
import { Text } from '@/components/Text';
import { ProgressBar } from '@/components/UploadProgress';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { UploadItem } from '@/stores/uploadStore';
import { colors, motion, radii, spacing } from '@/theme';

const TILE = 96;

function RemoveBadge({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={10} style={styles.remove}>
      <Feather name="x" size={14} color={colors.white} />
    </Pressable>
  );
}

export function AttachmentStrip({
  existing,
  uploads,
  onRemoveExisting,
  onRemoveUpload,
  onRetryUpload,
}: {
  existing: MediaAssetDto[];
  uploads: UploadItem[];
  onRemoveExisting: (assetId: string) => void;
  onRemoveUpload: (localId: string) => void;
  onRetryUpload: (localId: string) => void;
}) {
  const reduceMotion = useReducedMotion();
  if (existing.length === 0 && uploads.length === 0) return null;
  const entering = reduceMotion ? undefined : FadeIn.duration(motion.normal);
  const layout = reduceMotion ? undefined : LinearTransition.duration(motion.normal);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {existing.map((asset) => (
        <Animated.View key={asset.id} entering={entering} layout={layout} style={styles.tile}>
          <MediaThumb asset={asset} style={styles.thumb} radius={radii.md} />
          <RemoveBadge label="Remove attachment" onPress={() => onRemoveExisting(asset.id)} />
        </Animated.View>
      ))}
      {uploads.map((item) => (
        <Animated.View key={item.localId} entering={entering} layout={layout} style={styles.tile}>
          <MediaThumb
            local={{ uri: item.uri, kind: item.kind, durationMs: item.durationMs }}
            style={styles.thumb}
            radius={radii.md}
          />
          {item.status === 'uploading' || item.status === 'queued' ? (
            <View style={styles.progress} accessibilityLabel={`Uploading, ${Math.round(item.progress * 100)}%`}>
              <ProgressBar progress={item.progress} />
            </View>
          ) : null}
          {item.status === 'failed' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Upload didn’t finish. Retry"
              onPress={() => onRetryUpload(item.localId)}
              style={styles.failed}
            >
              <Feather name="rotate-cw" size={20} color={colors.white} />
              <Text variant="caption" color="white">
                Retry
              </Text>
            </Pressable>
          ) : null}
          {item.status === 'uploaded' ? (
            <View style={styles.done} accessibilityLabel="Uploaded">
              <Feather name="check" size={12} color={colors.white} />
            </View>
          ) : null}
          <RemoveBadge label="Remove attachment" onPress={() => onRemoveUpload(item.localId)} />
        </Animated.View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.xs, paddingVertical: spacing.xs, paddingRight: spacing.gutter },
  tile: { width: TILE, height: TILE },
  thumb: { width: TILE, height: TILE },
  remove: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 24,
    height: 24,
    borderRadius: radii.full,
    backgroundColor: colors.inkOverlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progress: { position: 'absolute', left: spacing.xs, right: spacing.xs, bottom: spacing.xs },
  failed: {
    ...StyleSheet.absoluteFill,
    borderRadius: radii.md,
    backgroundColor: colors.inkOverlay,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  done: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    width: 20,
    height: 20,
    borderRadius: radii.full,
    backgroundColor: colors.moss,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

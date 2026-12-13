import Feather from '@expo/vector-icons/Feather';
import { StyleSheet, View } from 'react-native';
import type { UploadItem } from '@/stores/uploadStore';
import { colors, radii, spacing } from '@/theme';
import { formatBytes } from '@/utils/media';
import { IconButton } from './IconButton';
import { MediaThumb } from './MediaThumb';
import { Text } from './Text';

export function ProgressBar({ progress }: { progress: number }) {
  const pct = Math.round(Math.max(0, Math.min(1, progress)) * 100);
  return (
    <View
      style={styles.track}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: pct }}
    >
      <View style={[styles.fill, { width: `${pct}%` }]} />
    </View>
  );
}

const KIND_LABEL = { PHOTO: 'Photo', VIDEO: 'Video', AUDIO: 'Voice note' } as const;

/** Per-file upload row with thin sage track, retry and remove. */
export function UploadProgress({
  item,
  onRetry,
  onRemove,
}: {
  item: UploadItem;
  onRetry: () => void;
  onRemove: () => void;
}) {
  const status =
    item.status === 'uploaded'
      ? 'Ready'
      : item.status === 'failed'
        ? item.error ?? 'Upload didn’t finish'
        : item.status === 'queued'
          ? 'Waiting…'
          : `Uploading ${Math.round(item.progress * 100)}%`;
  return (
    <View style={styles.row} accessible={false}>
      <MediaThumb local={{ uri: item.uri, kind: item.kind, durationMs: item.durationMs }} style={styles.thumb} radius={radii.sm} showBadge={false} />
      <View style={styles.text}>
        <Text variant="callout" numberOfLines={1}>
          {KIND_LABEL[item.kind]} · {formatBytes(item.sizeBytes)}
        </Text>
        <Text variant="caption" color={item.status === 'failed' ? 'danger' : 'mist'} numberOfLines={2} accessibilityLiveRegion="polite">
          {status}
        </Text>
        {item.status === 'uploading' || item.status === 'queued' ? <ProgressBar progress={item.progress} /> : null}
      </View>
      {item.status === 'failed' ? <IconButton icon="rotate-cw" label="Retry upload" color="moss" onPress={onRetry} /> : null}
      {item.status === 'uploaded' ? <Feather name="check-circle" size={20} color={colors.moss} /> : null}
      <IconButton icon="x" label={`Remove ${KIND_LABEL[item.kind].toLowerCase()}`} color="mist" onPress={onRemove} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  thumb: { width: 48, height: 48 },
  text: { flex: 1, gap: 4 },
  track: { height: 4, borderRadius: radii.full, backgroundColor: colors.cream, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.sage, borderRadius: radii.full },
});

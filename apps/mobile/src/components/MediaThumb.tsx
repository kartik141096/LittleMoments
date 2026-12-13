import Feather from '@expo/vector-icons/Feather';
import type { MediaAssetDto, MediaKind } from '@little-moments/shared';
import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, spacing } from '@/theme';
import { formatDuration } from '@/utils/media';
import { Text } from './Text';

export interface MediaThumbProps {
  /** A server asset … */
  asset?: Pick<MediaAssetDto, 'id' | 'kind' | 'status' | 'thumbnailUrl' | 'url' | 'durationMs'> | null;
  /** … or a local file that hasn't been uploaded yet. */
  local?: { uri: string; kind: MediaKind; durationMs?: number | null };
  style?: StyleProp<ViewStyle>;
  radius?: number;
  showBadge?: boolean;
  accessibilityLabel?: string;
  /** Use the full-size original for READY photos (e.g. a hero image), with the thumbnail as placeholder. */
  preferOriginal?: boolean;
}

const KIND_LABEL: Record<MediaKind, string> = { PHOTO: 'Photo', VIDEO: 'Video', AUDIO: 'Voice note' };

/** Square-ish media preview with sand placeholder, video duration badge and audio glyph. */
export function MediaThumb({ asset, local, style, radius = radii.lg, showBadge = true, accessibilityLabel, preferOriginal }: MediaThumbProps) {
  const kind: MediaKind = asset?.kind ?? local?.kind ?? 'PHOTO';
  const durationMs = asset?.durationMs ?? local?.durationMs ?? null;
  let uri: string | null = null;
  let cacheKey: string | undefined;
  if (local && kind !== 'AUDIO') uri = local.uri;
  else if (asset && kind !== 'AUDIO') {
    const useOriginal = kind === 'PHOTO' && asset.status === 'READY' && !!asset.url && (preferOriginal || !asset.thumbnailUrl);
    uri = useOriginal ? asset.url : asset.thumbnailUrl;
    cacheKey = `${asset.id}:${useOriginal ? 'orig' : 'thumb'}`;
  }
  const preparing = !!asset && !local && kind !== 'AUDIO' && !uri && asset.status !== 'FAILED' && asset.status !== 'REJECTED';
  const failed = !!asset && (asset.status === 'FAILED' || asset.status === 'REJECTED') && !uri;

  return (
    <View
      style={[styles.base, { borderRadius: radius }, style]}
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel ?? KIND_LABEL[kind]}
    >
      {uri ? (
        <Image
          source={{ uri, cacheKey }}
          placeholder={
            preferOriginal && asset?.thumbnailUrl ? { uri: asset.thumbnailUrl, cacheKey: `${asset.id}:thumb` } : undefined
          }
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={200}
          recyclingKey={cacheKey ?? uri}
          accessibilityIgnoresInvertColors
        />
      ) : kind === 'AUDIO' ? (
        <View style={styles.center}>
          <Feather name="mic" size={22} color={colors.moss} />
          <View style={styles.wave}>
            {[10, 18, 26, 14, 22, 12, 18].map((h, i) => (
              <View key={i} style={[styles.bar, { height: h }]} />
            ))}
          </View>
        </View>
      ) : preparing ? (
        <View style={styles.center}>
          <Feather name={kind === 'VIDEO' ? 'film' : 'image'} size={20} color={colors.mist} />
          <Text variant="caption" color="mist">
            Preparing…
          </Text>
        </View>
      ) : failed ? (
        <View style={styles.center}>
          <Feather name="alert-circle" size={20} color={colors.mist} />
          <Text variant="caption" color="mist">
            Unavailable
          </Text>
        </View>
      ) : (
        <View style={styles.center}>
          <Feather name="image" size={20} color={colors.mist} />
        </View>
      )}
      {showBadge && kind === 'VIDEO' ? (
        <View style={styles.badge}>
          <Feather name="play" size={10} color={colors.white} />
          {durationMs ? (
            <Text variant="caption" color="white" style={styles.badgeText}>
              {formatDuration(durationMs)}
            </Text>
          ) : null}
        </View>
      ) : null}
      {showBadge && kind === 'AUDIO' && durationMs ? (
        <View style={styles.badge}>
          <Text variant="caption" color="white" style={styles.badgeText}>
            {formatDuration(durationMs)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { backgroundColor: colors.sand, overflow: 'hidden' },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: spacing.xxs, backgroundColor: colors.cream },
  wave: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  bar: { width: 3, borderRadius: 2, backgroundColor: colors.sage },
  badge: {
    position: 'absolute',
    right: spacing.xs,
    bottom: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.inkOverlay,
    borderRadius: radii.full,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
  },
  badgeText: { fontSize: 11, lineHeight: 14 },
});

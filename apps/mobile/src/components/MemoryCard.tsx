import Feather from '@expo/vector-icons/Feather';
import { formatLongDate, type MemorySummaryDto } from '@little-moments/shared';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, spacing } from '@/theme';
import { MediaThumb } from './MediaThumb';
import { TagChip } from './TagChip';
import { useIsDesktop } from '@/hooks/useLayout';
import { Glass } from './Glass';
import { Text } from './Text';

export interface MemoryCardProps {
  memory: MemorySummaryDto;
  onPress: () => void;
  /** Hide the date overline (e.g. when a date rail already shows it). */
  hideDate?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function mediaCountLabel(counts: MemorySummaryDto['counts']): string | null {
  const parts: string[] = [];
  if (counts.photo) parts.push(`${counts.photo} photo${counts.photo === 1 ? '' : 's'}`);
  if (counts.video) parts.push(`${counts.video} video${counts.video === 1 ? '' : 's'}`);
  if (counts.audio) parts.push(`${counts.audio} voice note${counts.audio === 1 ? '' : 's'}`);
  return parts.length ? parts.join(' · ') : null;
}

export function MemoryCard({ memory, onPress, hideDate, compact, style }: MemoryCardProps) {
  const desktop = useIsDesktop();
  const date = formatLongDate(memory.occurredAt, { relative: true });
  const countLabel = mediaCountLabel(memory.counts);
  const total = memory.counts.photo + memory.counts.video + memory.counts.audio;
  const title = memory.title;
  const a11y = [memory.title ?? 'Untitled memory', date, countLabel].filter(Boolean).join(', ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityHint="Opens this memory"
      onPress={onPress}
      style={({ pressed }) => [pressed && styles.pressed, style]}
    >
      <Glass style={styles.card}>
      {memory.cover ? (
        <View>
          <MediaThumb
            asset={memory.cover}
            style={compact ? styles.coverCompact : desktop ? styles.coverWide : styles.cover}
            radius={radii.lg - spacing.xs}
          />
          {total > 1 ? (
            <View style={styles.count}>
              <Feather name="layers" size={12} color={colors.white} />
              <Text variant="caption" color="white" style={styles.countText}>
                {total}
              </Text>
            </View>
          ) : null}
        </View>
      ) : memory.excerpt ? (
        <View style={styles.quote}>
          <Feather name="feather" size={16} color={colors.moss} />
          <Text variant="story" numberOfLines={compact ? 4 : 6} style={styles.quoteText}>
            {memory.excerpt}
          </Text>
        </View>
      ) : null}
      <View style={styles.body}>
        {!hideDate ? (
          <Text variant="overline" color="mist">
            {date}
          </Text>
        ) : null}
        {title ? (
          <Text variant="title2" numberOfLines={2}>
            {title}
          </Text>
        ) : null}
        {memory.cover && memory.excerpt ? (
          <Text variant="body" color="inkSoft" numberOfLines={2}>
            {memory.excerpt}
          </Text>
        ) : null}
        {(memory.tags.length > 0 || countLabel) && !compact ? (
          <View style={styles.meta}>
            {memory.tags.slice(0, 3).map((t) => (
              <TagChip key={t.id} label={t.name} compact />
            ))}
            {countLabel ? (
              <Text variant="caption" color="mist" style={styles.countLabel}>
                {countLabel}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
      </Glass>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.lg,
    padding: spacing.xs,
    gap: spacing.xs,
  },
  pressed: { transform: [{ scale: 0.985 }], opacity: 0.92 },
  cover: { width: '100%', aspectRatio: 4 / 5 },
  // Desktop columns are wide: a landscape crop keeps one photo from filling the whole screen.
  coverWide: { width: '100%', aspectRatio: 16 / 10 },
  coverCompact: { width: '100%', aspectRatio: 1 },
  count: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.inkOverlay,
    borderRadius: radii.full,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
  },
  countText: { fontSize: 11, lineHeight: 14 },
  quote: {
    backgroundColor: colors.glassHighlight,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  quoteText: { color: colors.ink },
  body: { paddingHorizontal: spacing.xs, paddingBottom: spacing.xs, gap: spacing.xxs },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xxs, marginTop: spacing.xxs },
  countLabel: { marginLeft: spacing.xxs },
});

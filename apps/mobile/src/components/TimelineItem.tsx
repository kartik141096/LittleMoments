import { parseIsoDate, type MemorySummaryDto } from '@little-moments/shared';
import { StyleSheet, View } from 'react-native';
import { colors, spacing } from '@/theme';
import { MemoryCard } from './MemoryCard';
import { Text } from './Text';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function dayParts(isoDate: string): { day: string; weekday: string } {
  const d = parseIsoDate(isoDate);
  if (!d) return { day: '', weekday: '' };
  const weekday = WEEKDAYS[new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay()] ?? '';
  return { day: String(d.day), weekday };
}

export function TimelineItem({
  memory,
  onPress,
  showDate = true,
}: {
  memory: MemorySummaryDto;
  onPress: () => void;
  /** Only the first memory of a day shows the date on the rail. */
  showDate?: boolean;
}) {
  const { day, weekday } = dayParts(memory.occurredAt);
  return (
    <View style={styles.row}>
      <View style={styles.rail} aria-hidden>
        {showDate ? (
          <>
            <Text variant="title2" align="center">
              {day}
            </Text>
            <Text variant="overline" color="mist" align="center">
              {weekday}
            </Text>
          </>
        ) : null}
        <View style={styles.line} />
      </View>
      <MemoryCard memory={memory} onPress={onPress} style={styles.card} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.gutter, paddingBottom: spacing.lg },
  rail: { width: 40, alignItems: 'center', paddingTop: spacing.xs },
  line: { flex: 1, width: 1, backgroundColor: colors.sand, marginTop: spacing.xs },
  card: { flex: 1 },
});

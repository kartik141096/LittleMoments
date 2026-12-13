import Feather from '@expo/vector-icons/Feather';
import { formatLongDate, type LetterSummaryDto } from '@little-moments/shared';
import { Pressable, StyleSheet, View } from 'react-native';
import { Glass } from '@/components/Glass';
import { TagChip } from '@/components/TagChip';
import { Text } from '@/components/Text';
import { colors, radii, spacing } from '@/theme';
import { opensLabel, timeUntil } from './unlock';

/**
 * A letter in the list. Sealed letters look like closed envelopes and never show their words —
 * the API doesn't send an excerpt for them.
 */
export function LetterCard({ letter, childName, onPress }: { letter: LetterSummaryDto; childName: string; onPress: () => void }) {
  const sealed = letter.sealed;
  const opens = opensLabel(letter.unlock, childName);
  const until = letter.unlock.opensOn ? timeUntil(letter.unlock.opensOn) : null;
  const a11y = sealed
    ? `${letter.title}. Sealed letter, opens on ${opens ?? 'a later date'}.`
    : `${letter.title}. Written ${formatLongDate(letter.writtenAt)}.`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityHint="Opens this letter"
      onPress={onPress}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      <Glass style={styles.card}>
        <View style={styles.row}>
          <View style={[styles.seal, sealed ? styles.sealClosed : styles.sealOpen]}>
            <Feather name={sealed ? 'lock' : 'mail'} size={18} color={sealed ? colors.ivory : colors.moss} />
          </View>
          <View style={styles.text}>
            <Text variant="overline" color="mist">
              {sealed ? `Sealed${until ? ` · opens ${until}` : ''}` : `Written ${formatLongDate(letter.writtenAt)}`}
            </Text>
            <Text variant="title3" numberOfLines={2}>
              {letter.title}
            </Text>
            {sealed ? (
              <Text variant="callout" color="inkSoft" numberOfLines={2}>
                Opens on {opens}
              </Text>
            ) : letter.excerpt ? (
              <Text variant="body" color="inkSoft" numberOfLines={3}>
                {letter.excerpt}
              </Text>
            ) : null}
            {letter.category || letter.attachmentCount > 0 ? (
              <View style={styles.meta}>
                {letter.category ? <TagChip label={letter.category} compact /> : null}
                {letter.attachmentCount > 0 ? (
                  <View style={styles.count}>
                    <Feather name="paperclip" size={12} color={colors.mist} />
                    <Text variant="caption" color="mist">
                      {letter.attachmentCount}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
          <Feather name="chevron-right" size={18} color={colors.mist} />
        </View>
      </Glass>
    </Pressable>
  );
}

const SEAL = 40;

const styles = StyleSheet.create({
  pressed: { transform: [{ scale: 0.985 }], opacity: 0.92 },
  card: { borderRadius: radii.lg, padding: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  seal: { width: SEAL, height: SEAL, borderRadius: SEAL / 2, alignItems: 'center', justifyContent: 'center' },
  // A warm "wax seal" for sealed letters.
  sealClosed: { backgroundColor: colors.peach },
  sealOpen: { backgroundColor: colors.sage },
  text: { flex: 1, gap: spacing.xxs },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xxs },
  count: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});

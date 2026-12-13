import Feather from '@expo/vector-icons/Feather';
import { LETTER_UNLOCK_MAX_AGE, parseIsoDate, todayIsoDate, toIsoDate, type LetterUnlockInput } from '@little-moments/shared';
import { Pressable, StyleSheet, View } from 'react-native';
import { DateField } from '@/components/DateField';
import { IconButton } from '@/components/IconButton';
import { TagChip } from '@/components/TagChip';
import { Text } from '@/components/Text';
import { colors, radii, spacing } from '@/theme';
import { currentAgeYears, opensLabel, opensOnFor, ordinal, timeUntil, unlockProblem } from './unlock';

const AGE_IDEAS = [5, 10, 13, 16, 18, 21, 30];

function addYears(iso: string, years: number): string {
  const d = parseIsoDate(iso)!;
  return toIsoDate({ year: d.year + years, month: d.month, day: Math.min(d.day, 28) });
}

function tomorrow(): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d;
}

type Option = { type: LetterUnlockInput['type']; icon: keyof typeof Feather.glyphMap; title: string; hint: string };

export function UnlockField({
  value,
  onChange,
  childName,
  dateOfBirth,
}: {
  value: LetterUnlockInput;
  onChange: (next: LetterUnlockInput) => void;
  childName: string;
  dateOfBirth: string;
}) {
  const age = currentAgeYears(dateOfBirth);
  const minAge = age + 1;
  const ideas = [...new Set([minAge, ...AGE_IDEAS])].filter((a) => a >= minAge).sort((a, b) => a - b).slice(0, 7);
  const options: Option[] = [
    { type: 'NONE', icon: 'book-open', title: 'Open now', hint: 'Readable any time' },
    { type: 'DATE', icon: 'calendar', title: 'On a date', hint: 'Sealed until a day you choose' },
    { type: 'AGE', icon: 'gift', title: 'At an age', hint: `Sealed until ${childName}’s birthday` },
  ];

  const select = (type: LetterUnlockInput['type']) => {
    if (type === value.type) return;
    if (type === 'NONE') onChange({ type: 'NONE' });
    else if (type === 'DATE') onChange({ type: 'DATE', date: addYears(todayIsoDate(), 1) });
    else onChange({ type: 'AGE', age: ideas.includes(18) ? 18 : minAge });
  };

  const opensOn = opensOnFor(value, dateOfBirth);
  const problem = unlockProblem(value, dateOfBirth);
  const label = opensOn ? opensLabel({ type: value.type, age: value.type === 'AGE' ? value.age : null, opensOn }, childName) : null;
  const until = opensOn ? timeUntil(opensOn) : null;

  return (
    <View style={styles.wrap}>
      <View style={styles.options} accessibilityRole="radiogroup">
        {options.map((o) => {
          const selected = o.type === value.type;
          return (
            <Pressable
              key={o.type}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`${o.title}. ${o.hint}`}
              onPress={() => select(o.type)}
              style={({ pressed }) => [styles.option, selected && styles.optionSelected, pressed && styles.pressed]}
            >
              <Feather name={o.icon} size={18} color={selected ? colors.moss : colors.inkSoft} />
              <View style={styles.optionText}>
                <Text variant="callout" color={selected ? 'ink' : 'inkSoft'}>
                  {o.title}
                </Text>
                <Text variant="caption" color="mist" numberOfLines={2}>
                  {o.hint}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {value.type === 'DATE' ? (
        <DateField
          label="Opens on"
          value={value.date}
          onChange={(date) => onChange({ type: 'DATE', date })}
          minimumDate={tomorrow()}
          relative={false}
        />
      ) : null}

      {value.type === 'AGE' ? (
        <View style={styles.ageBox}>
          <View style={styles.stepper}>
            <IconButton
              icon="minus"
              label="Younger"
              disabled={value.age <= minAge}
              onPress={() => onChange({ type: 'AGE', age: Math.max(minAge, value.age - 1) })}
            />
            <View style={styles.ageValue}>
              <Text variant="display">{value.age}</Text>
              <Text variant="caption" color="mist">
                {ordinal(value.age)} birthday
              </Text>
            </View>
            <IconButton
              icon="plus"
              label="Older"
              disabled={value.age >= LETTER_UNLOCK_MAX_AGE}
              onPress={() => onChange({ type: 'AGE', age: Math.min(LETTER_UNLOCK_MAX_AGE, value.age + 1) })}
            />
          </View>
          <View style={styles.ideas}>
            {ideas.map((a) => (
              <TagChip key={a} label={String(a)} selected={value.age === a} onPress={() => onChange({ type: 'AGE', age: a })} />
            ))}
          </View>
        </View>
      ) : null}

      {value.type !== 'NONE' ? (
        <View style={styles.summary}>
          <Feather name="lock" size={16} color={problem ? colors.danger : colors.peach} />
          <Text variant="callout" color={problem ? 'danger' : 'inkSoft'} style={styles.summaryText}>
            {problem ?? `Opens on ${label}${until ? ` (${until})` : ''}. Until then it stays sealed.`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  options: { flexDirection: 'row', gap: spacing.xs },
  option: {
    flex: 1,
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.sand,
    backgroundColor: colors.glass,
  },
  optionSelected: { borderColor: colors.moss, backgroundColor: colors.sage },
  optionText: { gap: 2 },
  pressed: { opacity: 0.85 },
  ageBox: { gap: spacing.sm, alignItems: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  ageValue: { alignItems: 'center', minWidth: 90 },
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, justifyContent: 'center' },
  summary: {
    flexDirection: 'row',
    gap: spacing.xs,
    alignItems: 'flex-start',
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.cream,
  },
  summaryText: { flex: 1 },
});

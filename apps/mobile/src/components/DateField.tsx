import Feather from '@expo/vector-icons/Feather';
import DateTimePicker from '@react-native-community/datetimepicker';
import { calendarDateOf, formatLongDate, formatShortDate, parseIsoDate, toIsoDate } from '@little-moments/shared';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { colors, minTouch, radii, spacing } from '@/theme';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { Text } from './Text';

export function isoToLocalDate(iso: string): Date {
  const d = parseIsoDate(iso);
  return d ? new Date(d.year, d.month - 1, d.day, 12) : new Date();
}

export function localDateToIso(date: Date): string {
  return toIsoDate(calendarDateOf(date));
}

export interface DateFieldProps {
  label: string;
  value: string | null;
  onChange: (iso: string) => void;
  placeholder?: string;
  maximumDate?: Date;
  minimumDate?: Date;
  /** Use "Today"/"Yesterday" for recent dates. */
  relative?: boolean;
  error?: string | null;
  compact?: boolean;
}

/** Shows "Today" / "Yesterday" / "Tuesday, 3 December 2026"; opens the native picker. */
export function DateField({
  label,
  value,
  onChange,
  placeholder = 'Choose a date',
  maximumDate,
  minimumDate,
  relative = true,
  error,
  compact,
}: DateFieldProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Date>(value ? isoToLocalDate(value) : maximumDate ?? new Date());
  // Always show the actual date; prefix "Today"/"Yesterday" when relevant, e.g. "Today · 1 Dec 2026".
  const relativeLabel = value && relative ? formatLongDate(value, { relative: true }) : null;
  const display = !value
    ? placeholder
    : relativeLabel === 'Today' || relativeLabel === 'Yesterday'
      ? `${relativeLabel} · ${formatShortDate(value)}`
      : formatLongDate(value);

  const openPicker = () => {
    setDraft(value ? isoToLocalDate(value) : maximumDate ?? new Date());
    setOpen(true);
  };

  return (
    <View style={styles.wrapper}>
      {!compact ? (
        <Text variant="caption" color="inkSoft" style={styles.label}>
          {label}
        </Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${display}`}
        accessibilityHint="Opens a date picker"
        onPress={openPicker}
        style={({ pressed }) => [styles.field, compact && styles.compact, pressed && styles.pressed, error ? styles.errored : null]}
      >
        <Feather name="calendar" size={18} color={colors.moss} />
        <Text variant="callout" color={value ? 'ink' : 'mist'} style={compact ? undefined : styles.value}>
          {display}
        </Text>
        {!compact ? <Feather name="chevron-down" size={18} color={colors.mist} /> : null}
      </Pressable>
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : null}

      {open && Platform.OS === 'android' ? (
        <DateTimePicker
          value={draft}
          mode="date"
          maximumDate={maximumDate}
          minimumDate={minimumDate}
          onValueChange={(_e, date) => {
            setOpen(false);
            onChange(localDateToIso(date));
          }}
          onDismiss={() => setOpen(false)}
        />
      ) : null}
      {Platform.OS !== 'android' ? (
        <Sheet visible={open} onClose={() => setOpen(false)} title={label} scroll={false}>
          <DateTimePicker
            value={draft}
            mode="date"
            display="inline"
            accentColor={colors.moss}
            themeVariant="dark"
            maximumDate={maximumDate}
            minimumDate={minimumDate}
            onValueChange={(_e, date) => setDraft(date)}
          />
          <Button
            label="Done"
            onPress={() => {
              setOpen(false);
              onChange(localDateToIso(draft));
            }}
          />
        </Sheet>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.xs },
  label: { marginLeft: 2 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.cream,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    minHeight: 52,
  },
  compact: { alignSelf: 'flex-start', minHeight: minTouch, borderRadius: radii.full, paddingHorizontal: spacing.sm },
  pressed: { backgroundColor: colors.sand },
  errored: { borderWidth: 1.5, borderColor: colors.danger },
  value: { flex: 1 },
});

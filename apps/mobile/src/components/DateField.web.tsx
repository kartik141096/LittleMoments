import Feather from '@expo/vector-icons/Feather';
import { calendarDateOf, formatLongDate, formatShortDate, parseIsoDate, toIsoDate } from '@little-moments/shared';
import { useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, minTouch, radii, spacing } from '@/theme';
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
  relative?: boolean;
  error?: string | null;
  compact?: boolean;
}

/**
 * Web version: same look as the native field; opens the browser's own date picker through a
 * native `<input type="date">` (the RN community picker has no web implementation).
 */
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
  const inputRef = useRef<HTMLInputElement>(null);
  const relativeLabel = value && relative ? formatLongDate(value, { relative: true }) : null;
  const display = !value
    ? placeholder
    : relativeLabel === 'Today' || relativeLabel === 'Yesterday'
      ? `${relativeLabel} · ${formatShortDate(value)}`
      : formatLongDate(value);

  const open = () => {
    const input = inputRef.current;
    if (!input) return;
    // showPicker() is the standard way to open the native date picker programmatically.
    try {
      input.showPicker();
    } catch {
      input.focus();
      input.click();
    }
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
        onPress={open}
        style={({ pressed }) => [styles.field, compact && styles.compact, pressed && styles.pressed, error ? styles.errored : null]}
      >
        <Feather name="calendar" size={18} color={colors.moss} />
        <Text variant="callout" color={value ? 'ink' : 'mist'} style={compact ? undefined : styles.value}>
          {display}
        </Text>
        {!compact ? <Feather name="chevron-down" size={18} color={colors.mist} /> : null}
        <input
          ref={inputRef}
          type="date"
          aria-hidden
          tabIndex={-1}
          value={value ?? ''}
          max={maximumDate ? localDateToIso(maximumDate) : undefined}
          min={minimumDate ? localDateToIso(minimumDate) : undefined}
          onChange={(e) => {
            if (e.target.value && parseIsoDate(e.target.value)) onChange(e.target.value);
          }}
          style={hiddenInput}
        />
      </Pressable>
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

// Kept in the layout (so showPicker anchors to the field) but invisible.
const hiddenInput = {
  position: 'absolute' as const,
  left: 0,
  bottom: 0,
  width: 1,
  height: 1,
  opacity: 0,
  border: 0,
  padding: 0,
  colorScheme: 'dark',
  pointerEvents: 'none' as const,
};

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
  compact: { alignSelf: 'flex-start', minHeight: minTouch, borderRadius: minTouch / 2, paddingHorizontal: spacing.sm },
  pressed: { backgroundColor: colors.sand },
  errored: { borderWidth: 1.5, borderColor: colors.danger },
  value: { flex: 1 },
});

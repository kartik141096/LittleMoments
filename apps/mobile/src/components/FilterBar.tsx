import { ScrollView, StyleSheet } from 'react-native';
import { spacing } from '@/theme';
import { TagChip } from './TagChip';

export interface FilterOption<T extends string> {
  value: T;
  label: string;
}

export interface FilterBarProps<T extends string> {
  options: FilterOption<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
}

/** Horizontally scrolling single-select chips. */
export function FilterBar<T extends string>({ options, value, onChange, accessibilityLabel = 'Filters' }: FilterBarProps<T>) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="tablist"
    >
      {options.map((o) => (
        <TagChip key={o.value} label={o.label} selected={o.value === value} onPress={() => onChange(o.value)} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: spacing.gutter, gap: spacing.xs, paddingVertical: spacing.xs },
});

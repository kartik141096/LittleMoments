import Feather from '@expo/vector-icons/Feather';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { colors, minTouch, radii, spacing, typography } from '@/theme';

export interface SearchFieldProps extends Omit<TextInputProps, 'style' | 'value' | 'onChangeText'> {
  value: string;
  onChangeText: (text: string) => void;
}

export function SearchField({ value, onChangeText, placeholder = 'Search', ...rest }: SearchFieldProps) {
  return (
    <View style={styles.pill}>
      <Feather name="search" size={18} color={colors.mist} />
      <TextInput
        keyboardAppearance="dark"
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.mist}
        accessibilityLabel={placeholder}
        returnKeyType="search"
        selectionColor={colors.moss}
        style={styles.input}
        {...rest}
      />
      {value.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          onPress={() => onChangeText('')}
          style={styles.clear}
        >
          <Feather name="x-circle" size={18} color={colors.mist} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cream,
    borderRadius: radii.full,
    paddingLeft: spacing.md,
    minHeight: minTouch,
    gap: spacing.xs,
  },
  input: { flex: 1, ...typography.body, color: colors.ink, paddingVertical: spacing.xs },
  clear: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
});

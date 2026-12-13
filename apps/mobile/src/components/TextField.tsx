import Feather from '@expo/vector-icons/Feather';
import { forwardRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { colors, fonts, minTouch, radii, spacing, typography } from '@/theme';
import { Text } from './Text';

export interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  error?: string | null;
  hint?: string | null;
  /** Serif, borderless multiline field for titles and stories (what the parent writes). */
  variant?: 'default' | 'story' | 'title';
  /** Adds a show/hide toggle for passwords. */
  secureToggle?: boolean;
}

export const TextField = forwardRef<ComponentRef<typeof TextInput>, TextFieldProps>(function TextField(
  { label, error, hint, variant = 'default', secureToggle, secureTextEntry, multiline, onFocus, onBlur, ...rest },
  ref,
) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const isSecure = secureToggle ? hidden : secureTextEntry;
  const serif = variant !== 'default';

  return (
    <View style={styles.wrapper}>
      {label ? (
        <Text variant="caption" color="inkSoft" style={styles.label}>
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.field,
          serif ? styles.fieldSerif : null,
          focused && !serif ? styles.focused : null,
          error ? styles.errored : null,
        ]}
      >
        <TextInput
          keyboardAppearance="dark"
          ref={ref}
          accessibilityLabel={label ?? rest.placeholder}
          accessibilityHint={hint ?? undefined}
          allowFontScaling
          placeholderTextColor={colors.mist}
          selectionColor={colors.moss}
          cursorColor={colors.moss}
          secureTextEntry={isSecure}
          multiline={multiline ?? variant === 'story'}
          textAlignVertical={multiline || variant === 'story' ? 'top' : 'center'}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            variant === 'story' ? styles.story : null,
            variant === 'title' ? styles.title : null,
            (multiline && variant === 'default') ? styles.multiline : null,
          ]}
          {...rest}
        />
        {secureToggle ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            onPress={() => setHidden((h) => !h)}
            style={styles.toggle}
            hitSlop={6}
          >
            <Feather name={hidden ? 'eye' : 'eye-off'} size={20} color={colors.mist} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text variant="caption" color="danger" style={styles.below} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" color="mist" style={styles.below}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: { gap: spacing.xs },
  label: { marginLeft: 2 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cream,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.cream,
    minHeight: 52,
  },
  fieldSerif: { backgroundColor: colors.transparent, borderColor: colors.transparent, minHeight: minTouch },
  focused: { borderColor: colors.moss },
  errored: { borderColor: colors.danger },
  input: {
    flex: 1,
    ...typography.body,
    color: colors.ink,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  multiline: { minHeight: 110 },
  story: { ...typography.story, fontFamily: fonts.serif, minHeight: 140, paddingHorizontal: 0 },
  title: { ...typography.title1, paddingHorizontal: 0 },
  toggle: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  below: { marginLeft: 2 },
});

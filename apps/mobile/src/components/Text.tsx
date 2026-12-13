import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { colors, maxFontScale, typography, type ColorToken, type TypographyVariant } from '@/theme';

export interface TextProps extends RNTextProps {
  variant?: TypographyVariant;
  color?: ColorToken;
  align?: 'left' | 'center' | 'right';
  /** Cap Dynamic Type for layout-critical labels (defaults to 1.4× for overline/caption). */
  capScale?: boolean;
}

export function Text({ variant = 'body', color = 'ink', align, capScale, style, ...rest }: TextProps) {
  const capped = capScale ?? (variant === 'overline' || variant === 'caption');
  return (
    <RNText
      allowFontScaling
      maxFontSizeMultiplier={capped ? maxFontScale : undefined}
      style={[typography[variant], { color: colors[color] }, align ? { textAlign: align } : null, style]}
      {...rest}
    />
  );
}

import { Image } from 'expo-image';
import type { StyleProp, ImageStyle } from 'react-native';

const LOGO = require('../../assets/logo/logo.png');

/**
 * The Little Moments mark: a parent and child above one shared heart.
 * Source artwork: assets/logo/little-moments-logo.svg.
 */
export function Logo({ size = 96, style }: { size?: number; style?: StyleProp<ImageStyle> }) {
  return (
    <Image
      source={LOGO}
      style={[{ width: size, height: size }, style]}
      contentFit="contain"
      accessibilityRole="image"
      accessibilityLabel="Little Moments logo"
    />
  );
}

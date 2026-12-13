import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { colors, radii } from '@/theme';
import { Text } from './Text';

export interface AvatarProps {
  name: string;
  uri?: string | null;
  /** Stable cache key (e.g. child id + "avatar") so rotating signed URLs reuse the cache. */
  cacheKey?: string;
  size?: number;
  ring?: boolean;
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '·';
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? '' : '';
  return (first + last).toUpperCase();
}

export function Avatar({ name, uri, cacheKey, size = 56, ring }: AvatarProps) {
  const dim = { width: size, height: size, borderRadius: radii.full };
  return (
    <View
      style={[styles.base, dim, ring && styles.ring]}
      accessibilityRole="image"
      accessibilityLabel={`${name}'s photo`}
    >
      {uri ? (
        <Image
          source={{ uri, cacheKey }}
          style={dim}
          contentFit="cover"
          transition={200}
          placeholder={null}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <Text
          style={{ fontSize: size * 0.36, lineHeight: size * 0.44 }}
          variant="title2"
          color="ivory"
          capScale
        >
          {initialsOf(name)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { backgroundColor: colors.peach, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  ring: { borderWidth: 3, borderColor: colors.ivory },
});

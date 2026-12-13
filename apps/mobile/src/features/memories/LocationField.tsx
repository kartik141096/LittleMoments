import Feather from '@expo/vector-icons/Feather';
import type { MemoryLocation } from '@little-moments/shared';
import * as Location from 'expo-location';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, Platform } from 'react-native';
import { IconButton } from '@/components/IconButton';
import { Text } from '@/components/Text';
import { colors, minTouch, radii, spacing } from '@/theme';

function placeName(address: Location.LocationGeocodedAddress | undefined): string | null {
  if (!address) return null;
  const primary = address.name && !/^\d/.test(address.name) ? address.name : address.street ?? address.district;
  const area = address.city ?? address.subregion ?? address.region ?? address.country;
  const parts = [primary, area].filter((p): p is string => !!p && p.trim().length > 0);
  const unique = parts.filter((p, i) => parts.indexOf(p) === i);
  return unique.length ? unique.join(', ') : null;
}

/** Location is only requested after an explicit tap, and can always be removed. */
export function LocationField({
  value,
  onChange,
}: {
  value: MemoryLocation | null;
  onChange: (next: MemoryLocation | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const add = async () => {
    setMessage(null);
    setBusy(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setMessage(
          Platform.OS === 'web'
            ? 'Location access is off. You can allow it from the site settings next to the address bar.'
            : 'Location access is off. You can allow it in Settings if you’d like to add places.',
        );
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = position.coords;
      let name: string | null = null;
      try {
        name = placeName((await Location.reverseGeocodeAsync({ latitude, longitude }))[0]);
      } catch {
        name = null;
      }
      onChange({ name: name ?? 'Pinned location', latitude, longitude });
    } catch {
      setMessage('We couldn’t find where you are just now. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (value) {
    return (
      <View style={styles.chip}>
        <Feather name="map-pin" size={16} color={colors.moss} />
        <Text variant="callout" style={styles.name} numberOfLines={1}>
          {value.name}
        </Text>
        <IconButton icon="x" label="Remove location" color="mist" onPress={() => onChange(null)} />
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add location"
        accessibilityHint="Uses your current location once, to name where this happened"
        onPress={add}
        disabled={busy}
        style={({ pressed }) => [styles.add, pressed && styles.pressed]}
      >
        {busy ? <ActivityIndicator color={colors.moss} /> : <Feather name="map-pin" size={18} color={colors.moss} />}
        <Text variant="callout" color="mossDeep">
          {busy ? 'Finding where you are…' : 'Add location'}
        </Text>
      </Pressable>
      {message ? (
        <Text variant="caption" color="mist">
          {message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xxs },
  add: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: minTouch, alignSelf: 'flex-start', paddingRight: spacing.sm },
  pressed: { opacity: 0.7 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.cream,
    borderRadius: radii.md,
    paddingLeft: spacing.md,
  },
  name: { flex: 1 },
});

import * as Device from 'expo-device';
import { Platform } from 'react-native';

/** A human label for the sessions list, e.g. "iPhone 16" — no unique identifiers. */
export function deviceName(): string {
  return Device.modelName ?? (Platform.OS === 'ios' ? 'iPhone' : 'Android phone');
}

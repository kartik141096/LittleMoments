import * as SecureStore from 'expo-secure-store';

// Tokens live only in the platform keychain/keystore — never AsyncStorage or plain files.
const KEYS = {
  accessToken: 'lm.accessToken',
  refreshToken: 'lm.refreshToken',
  user: 'lm.user',
} as const;

type Key = keyof typeof KEYS;

const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export const secureStorage = {
  get: (key: Key) => SecureStore.getItemAsync(KEYS[key], options),
  set: (key: Key, value: string) => SecureStore.setItemAsync(KEYS[key], value, options),
  remove: (key: Key) => SecureStore.deleteItemAsync(KEYS[key], options),
  clear: async () => {
    await Promise.all((Object.keys(KEYS) as Key[]).map((k) => SecureStore.deleteItemAsync(KEYS[k], options)));
  },
};

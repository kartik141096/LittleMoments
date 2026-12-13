// Web: nothing sensitive is persisted in the browser (no localStorage/sessionStorage/IndexedDB).
// The short-lived access token lives in memory only; the refresh token is an httpOnly cookie the
// page can never read. A reload restores the session through that cookie.
const KEYS = ['accessToken', 'refreshToken', 'user'] as const;
type Key = (typeof KEYS)[number];

const memory = new Map<Key, string>();

export const secureStorage = {
  get: async (key: Key) => (key === 'refreshToken' ? null : memory.get(key) ?? null),
  set: async (key: Key, value: string) => {
    if (key !== 'refreshToken') memory.set(key, value);
  },
  remove: async (key: Key) => {
    memory.delete(key);
  },
  clear: async () => {
    memory.clear();
  },
};

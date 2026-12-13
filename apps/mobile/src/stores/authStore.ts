import type { AuthResponse, AuthTokens, UserDto } from '@little-moments/shared';
import { create } from 'zustand';
import { authApi } from '@/api/auth';
import { configureApiClient, refreshAccessToken } from '@/api/client';
import { IS_WEB } from '@/api/config';
import { isApiError } from '@/api/errors';
import { queryClient } from '@/api/queryClient';
import { usersApi } from '@/api/users';
import { secureStorage } from '@/utils/secureStorage';
import { useAmbientStore } from './ambientStore';
import { useUiStore } from './uiStore';
import { useUploadStore } from './uploadStore';

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';

interface AuthState {
  status: AuthStatus;
  user: UserDto | null;
  accessToken: string | null;
  refreshToken: string | null;
  bootstrap: () => Promise<void>;
  signIn: (response: AuthResponse) => Promise<void>;
  setTokens: (tokens: AuthTokens) => Promise<void>;
  setUser: (user: UserDto) => void;
  /** Sign out locally. When `remote` is true, also revokes the refresh token on the server. */
  signOut: (opts?: { remote?: boolean }) => Promise<void>;
}

async function persistUser(user: UserDto) {
  try {
    await secureStorage.set('user', JSON.stringify(user));
  } catch {
    // Non-fatal: we can always re-fetch /users/me.
  }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'loading',
  user: null,
  accessToken: null,
  refreshToken: null,

  bootstrap: async () => {
    let refreshToken: string | null = null;
    let accessToken: string | null = null;
    let cachedUser: UserDto | null = null;
    try {
      [refreshToken, accessToken] = await Promise.all([secureStorage.get('refreshToken'), secureStorage.get('accessToken')]);
      const rawUser = await secureStorage.get('user');
      cachedUser = rawUser ? (JSON.parse(rawUser) as UserDto) : null;
    } catch {
      refreshToken = null;
    }
    await useUiStore.getState().loadPrefs();

    if (IS_WEB) {
      // Web: nothing long-lived is stored in the browser. Restore the session (if any) via the
      // httpOnly refresh cookie, then load the user.
      try {
        const token = await refreshAccessToken();
        if (!token) {
          set({ status: 'signedOut', user: null, accessToken: null, refreshToken: null });
          return;
        }
        const user = await usersApi.me();
        set({ user, status: 'signedIn' });
      } catch {
        set({ status: 'signedOut', user: null, accessToken: null, refreshToken: null });
      }
      return;
    }

    if (!refreshToken) {
      set({ status: 'signedOut', user: null, accessToken: null, refreshToken: null });
      return;
    }
    set({ accessToken, refreshToken });
    try {
      const user = await usersApi.me();
      await persistUser(user);
      set({ user, status: 'signedIn' });
    } catch (e) {
      if (isApiError(e) && e.isNetworkError && cachedUser) {
        // Offline launch: keep the session; queries will retry when the network returns.
        set({ user: cachedUser, status: 'signedIn' });
        return;
      }
      if (get().status !== 'signedOut') await get().signOut();
    }
  },

  signIn: async ({ user, tokens }) => {
    await Promise.all([
      secureStorage.set('accessToken', tokens.accessToken),
      tokens.refreshToken ? secureStorage.set('refreshToken', tokens.refreshToken) : Promise.resolve(),
      persistUser(user),
    ]);
    queryClient.clear();
    set({ user, accessToken: tokens.accessToken, refreshToken: tokens.refreshToken, status: 'signedIn' });
  },

  setTokens: async (tokens) => {
    set({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
    await Promise.all([
      secureStorage.set('accessToken', tokens.accessToken),
      tokens.refreshToken ? secureStorage.set('refreshToken', tokens.refreshToken) : Promise.resolve(),
    ]);
  },

  setUser: (user) => {
    set({ user });
    void persistUser(user);
  },

  signOut: async (opts) => {
    const { refreshToken } = get();
    if (opts?.remote && (refreshToken || IS_WEB)) {
      try {
        await authApi.logout(refreshToken);
      } catch {
        // Best effort: local sign-out always succeeds.
      }
    }
    set({ status: 'signedOut', user: null, accessToken: null, refreshToken: null });
    try {
      await secureStorage.clear();
    } catch {
      // ignore
    }
    useUploadStore.getState().reset();
    useUiStore.getState().reset();
    useAmbientStore.getState().setPhoto(null);
    queryClient.clear();
  },
}));

configureApiClient({
  getAccessToken: () => useAuthStore.getState().accessToken,
  getRefreshToken: () => useAuthStore.getState().refreshToken,
  onTokensRefreshed: (tokens) => useAuthStore.getState().setTokens(tokens),
  onAuthFailure: async () => {
    if (useAuthStore.getState().status === 'signedOut') return;
    await useAuthStore.getState().signOut();
    useUiStore.getState().showToast('Your session has ended. Please sign in again.');
  },
});

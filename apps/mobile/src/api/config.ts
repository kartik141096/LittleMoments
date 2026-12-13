import { Platform } from 'react-native';

const DEFAULT_API_URL = 'http://localhost:4000/api/v1';

/** True in the browser build. Web clients get their refresh token as an httpOnly cookie. */
export const IS_WEB = Platform.OS === 'web';

function webApiUrl(): string {
  // Production web builds set EXPO_PUBLIC_WEB_API_URL. In development, talk to the API on the same
  // host the page was loaded from, so the refresh cookie stays same-site (SameSite=Strict).
  if (process.env.EXPO_PUBLIC_WEB_API_URL) return process.env.EXPO_PUBLIC_WEB_API_URL;
  if (typeof window !== 'undefined' && window.location?.hostname) {
    // Behind the local HTTPS gateway everything shares one origin (see infrastructure/docker/caddy).
    if (window.location.protocol === 'https:') return `${window.location.origin}/api/v1`;
    return `${window.location.protocol}//${window.location.hostname}:4000/api/v1`;
  }
  return DEFAULT_API_URL;
}

/**
 * Base URL of the API including `/api/v1`. Set `EXPO_PUBLIC_API_URL` in `apps/mobile/.env`.
 * On a physical device use your computer's LAN IP (e.g. http://192.168.1.23:4000/api/v1).
 */
export const API_URL: string = (IS_WEB ? webApiUrl() : process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL).replace(/\/+$/, '');

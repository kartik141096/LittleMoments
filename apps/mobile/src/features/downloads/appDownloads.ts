import { Platform } from 'react-native';

export type DownloadPlatform = 'android' | 'ios';

export interface AppDownload {
  platform: DownloadPlatform;
  /** Where the installable build lives, or null when none has been published yet. */
  url: string | null;
}

function clean(value: string | undefined): string | null {
  const v = value?.trim();
  return v ? v : null;
}

/**
 * Download links for the installable phone apps, set at build time:
 * - EXPO_PUBLIC_ANDROID_DOWNLOAD_URL: a direct link to the .apk (EAS build artifact, storage bucket, etc.).
 * - EXPO_PUBLIC_IOS_DOWNLOAD_URL: an iPhone install link (EAS internal-distribution install page,
 *   or a TestFlight public link). iPhones cannot install a raw .ipa from a plain download.
 */
export function appDownloads(): Record<DownloadPlatform, AppDownload> {
  return {
    android: { platform: 'android', url: clean(process.env.EXPO_PUBLIC_ANDROID_DOWNLOAD_URL) },
    ios: { platform: 'ios', url: clean(process.env.EXPO_PUBLIC_IOS_DOWNLOAD_URL) },
  };
}

/** Best guess at the visitor's phone platform, so the matching option can be shown first. */
export function detectDevicePlatform(userAgent?: string): DownloadPlatform | null {
  if (userAgent === undefined && (Platform.OS === 'android' || Platform.OS === 'ios')) return Platform.OS;
  const ua = userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
  return null;
}

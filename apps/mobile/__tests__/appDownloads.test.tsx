import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Linking from 'expo-linking';
import GetTheAppScreen from '@/app/get-app';
import { appDownloads, detectDevicePlatform } from '@/features/downloads/appDownloads';

jest.mock('expo-linking', () => ({ openURL: jest.fn(() => Promise.resolve(true)) }));
// The page wrapper and header depend on the router tree; render the content alone.
jest.mock('@/components/Screen', () => ({ Screen: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/components/ScreenHeader', () => ({ ScreenHeader: () => null }));

const ENV = { ...process.env };
afterEach(() => {
  process.env = { ...ENV };
  jest.clearAllMocks();
});

describe('appDownloads', () => {
  it('reads trimmed links and treats blanks as unavailable', () => {
    process.env.EXPO_PUBLIC_ANDROID_DOWNLOAD_URL = '  https://example.com/app.apk ';
    process.env.EXPO_PUBLIC_IOS_DOWNLOAD_URL = '   ';
    const d = appDownloads();
    expect(d.android.url).toBe('https://example.com/app.apk');
    expect(d.ios.url).toBeNull();
  });
});

describe('detectDevicePlatform', () => {
  it('recognises Android and iOS browsers', () => {
    expect(detectDevicePlatform('Mozilla/5.0 (Linux; Android 15; Pixel 9)')).toBe('android');
    expect(detectDevicePlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)')).toBe('ios');
    expect(detectDevicePlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0)')).toBeNull();
  });
});

describe('Get the app screen', () => {
  it('opens the Android link and disables a platform without one', async () => {
    process.env.EXPO_PUBLIC_ANDROID_DOWNLOAD_URL = 'https://example.com/app.apk';
    delete process.env.EXPO_PUBLIC_IOS_DOWNLOAD_URL;
    await render(<GetTheAppScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Download for Android' }));
    expect(Linking.openURL).toHaveBeenCalledWith('https://example.com/app.apk');
    expect(screen.getByRole('button', { name: 'Not available yet' })).toBeDisabled();
  });
});

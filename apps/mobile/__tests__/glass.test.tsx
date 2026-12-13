import { render, screen } from '@testing-library/react-native';
import { Platform, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Backdrop } from '@/components/Backdrop';
import { Glass } from '@/components/Glass';
import { Screen } from '@/components/Screen';
import { GlassModeProvider } from '@/theme/GlassModeProvider';

jest.mock('expo-router', () => ({ ...jest.requireActual('expo-router'), useIsFocused: () => true }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

describe('glass theme renders without crashing', () => {
  it('renders provider, screen, backdrop and glass surfaces', async () => {
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <GlassModeProvider>
          <Screen>
            <Backdrop />
            <Glass blurSource="active">
              <Text>Tab bar glass</Text>
            </Glass>
            <Glass>
              <Text>Inside glass</Text>
            </Glass>
            <Glass strong tint="#007AFF" interactive flat>
              <Text>Tinted glass</Text>
            </Glass>
          </Screen>
        </GlassModeProvider>
      </SafeAreaProvider>,
    );
    expect(screen.getByText('Inside glass')).toBeTruthy();
    expect(screen.getByText('Tinted glass')).toBeTruthy();
    expect(screen.getByText('Tab bar glass')).toBeTruthy();
  });

  it('renders real-blur glass on Android 12+ (API 34)', async () => {
    if (Platform.OS !== 'android') return;
    const original = Platform.Version;
    Object.defineProperty(Platform, 'Version', { value: 34, configurable: true });
    try {
      await render(
        <SafeAreaProvider initialMetrics={metrics}>
          <GlassModeProvider>
            <Screen>
              <Glass>
                <Text>Blurred card</Text>
              </Glass>
            </Screen>
            <Glass blurSource="active">
              <Text>Blurred tab bar</Text>
            </Glass>
          </GlassModeProvider>
        </SafeAreaProvider>,
      );
      expect(screen.getByText('Blurred card')).toBeTruthy();
      expect(screen.getByText('Blurred tab bar')).toBeTruthy();
    } finally {
      Object.defineProperty(Platform, 'Version', { value: original, configurable: true });
    }
  });
});

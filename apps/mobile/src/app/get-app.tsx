import Feather from '@expo/vector-icons/Feather';
import * as Linking from 'expo-linking';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Text } from '@/components/Text';
import { appDownloads, detectDevicePlatform, type AppDownload, type DownloadPlatform } from '@/features/downloads/appDownloads';
import { toast } from '@/stores/uiStore';
import { colors, radii, spacing } from '@/theme';

const COPY: Record<DownloadPlatform, { title: string; file: string; icon: keyof typeof Feather.glyphMap; button: string; steps: string[] }> = {
  android: {
    title: 'Android',
    file: 'Installable APK file',
    icon: 'smartphone',
    button: 'Download for Android',
    steps: [
      'Open this page on your Android phone and tap Download.',
      'Open the downloaded file. If asked, allow your browser to install apps.',
      'Tap Install, then open Little Moments and sign in.',
    ],
  },
  ios: {
    title: 'iPhone and iPad',
    file: 'Install link for iOS',
    icon: 'tablet',
    button: 'Install on iPhone',
    steps: [
      'Open this page in Safari on your iPhone and tap Install.',
      'Follow the prompts to install. Your device may need to be registered with us first.',
      'Open Little Moments and sign in.',
    ],
  },
};

function DownloadCard({ download, suggested }: { download: AppDownload; suggested: boolean }) {
  const copy = COPY[download.platform];
  const open = async () => {
    if (!download.url) return;
    try {
      await Linking.openURL(download.url);
    } catch {
      toast('The download didn’t open. Please try again.', 'error');
    }
  };
  return (
    <View style={[styles.card, suggested && styles.suggested]} testID={`download-${download.platform}`}>
      <View style={styles.cardHead}>
        <Feather name={copy.icon} size={24} color={colors.mossDeep} />
        <View style={styles.flex}>
          <Text variant="title3">{copy.title}</Text>
          <Text variant="caption" color="mist">
            {suggested ? `${copy.file} · Recommended for this device` : copy.file}
          </Text>
        </View>
      </View>
      <View style={styles.steps}>
        {copy.steps.map((step, i) => (
          <Text key={step} variant="callout" color="inkSoft">
            {`${i + 1}. ${step}`}
          </Text>
        ))}
      </View>
      <Button
        label={download.url ? copy.button : 'Not available yet'}
        icon={download.url ? 'download' : undefined}
        variant={suggested ? 'primary' : 'secondary'}
        disabled={!download.url}
        onPress={() => void open()}
      />
    </View>
  );
}

export default function GetTheAppScreen() {
  const downloads = appDownloads();
  const device = detectDevicePlatform();
  const order: DownloadPlatform[] = device === 'ios' ? ['ios', 'android'] : ['android', 'ios'];

  return (
    <Screen header={<ScreenHeader title="Get the app" />} contentStyle={styles.content}>
      <Text variant="body" color="inkSoft">
        Install Little Moments on your phone to capture photos, videos and voice notes the moment they happen. Sign in
        with the same account and your journal is all there.
      </Text>
      {order.map((p) => (
        <DownloadCard key={p} download={downloads[p]} suggested={device === p} />
      ))}
      <Text variant="caption" color="mist">
        These are early test builds shared directly by the Little Moments team, not app store releases. Only install
        files you downloaded from this page.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg, paddingTop: spacing.md },
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    backgroundColor: colors.cream,
  },
  suggested: { borderColor: colors.moss },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: 2 },
  steps: { gap: spacing.xs },
});

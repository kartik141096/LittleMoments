import Feather from '@expo/vector-icons/Feather';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, type AudioPlayer } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { Text } from '@/components/Text';
import { colors, minTouch, radii, spacing } from '@/theme';
import { formatDuration } from '@/utils/media';

/** Play/pause + scrubber + elapsed/total for an existing AudioPlayer. */
export function AudioControls({
  player,
  fallbackDurationMs,
  label = 'Voice note',
}: {
  player: AudioPlayer;
  fallbackDurationMs?: number | null;
  label?: string;
}) {
  const status = useAudioPlayerStatus(player);
  const [width, setWidth] = useState(0);
  const [scrubbing, setScrubbing] = useState<number | null>(null);
  const durationSec = status.duration > 0 ? status.duration : (fallbackDurationMs ?? 0) / 1000;
  const current = scrubbing ?? status.currentTime;
  const fraction = durationSec > 0 ? Math.min(1, current / durationSec) : 0;

  useEffect(() => {
    if (status.didJustFinish) {
      void player.seekTo(0);
    }
  }, [status.didJustFinish, player]);

  const toggle = async () => {
    if (status.playing) {
      player.pause();
      return;
    }
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => undefined);
    if (durationSec > 0 && status.currentTime >= durationSec - 0.05) await player.seekTo(0);
    player.play();
  };

  const positionFor = (e: GestureResponderEvent) => {
    if (width <= 0 || durationSec <= 0) return 0;
    return Math.max(0, Math.min(1, e.nativeEvent.locationX / width)) * durationSec;
  };

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={status.playing ? `Pause ${label}` : `Play ${label}`}
        onPress={toggle}
        disabled={!status.isLoaded}
        style={({ pressed }) => [styles.play, pressed && styles.playPressed, !status.isLoaded && styles.disabled]}
      >
        <Feather name={status.playing ? 'pause' : 'play'} size={20} color={colors.white} />
      </Pressable>
      <View style={styles.middle}>
        <View
          style={styles.scrubArea}
          onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={`${label} position`}
          accessibilityValue={{ text: `${formatDuration(current * 1000)} of ${formatDuration(durationSec * 1000)}` }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => {
            const delta = e.nativeEvent.actionName === 'increment' ? 5 : -5;
            void player.seekTo(Math.max(0, Math.min(durationSec, status.currentTime + delta)));
          }}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={(e) => setScrubbing(positionFor(e))}
          onResponderMove={(e) => setScrubbing(positionFor(e))}
          onResponderRelease={(e) => {
            const target = positionFor(e);
            setScrubbing(null);
            void player.seekTo(target);
          }}
          onResponderTerminate={() => setScrubbing(null)}
        >
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${fraction * 100}%` }]} />
          </View>
          <View style={[styles.knob, { left: Math.max(0, fraction * width - 7) }]} />
        </View>
        <View style={styles.times}>
          <Text variant="caption" color="mist">
            {formatDuration(current * 1000)}
          </Text>
          <Text variant="caption" color="mist">
            {formatDuration(durationSec * 1000)}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** Self-contained audio player for a remote (signed) URL. */
export function AudioPlayerCard({ url, durationMs, label }: { url: string; durationMs?: number | null; label?: string }) {
  const player = useAudioPlayer({ uri: url });
  const lastUrl = useRef(url);
  useEffect(() => {
    // Signed URLs rotate on refetch; only swap the source when nothing is playing.
    if (url !== lastUrl.current && !player.playing) {
      lastUrl.current = url;
      player.replace({ uri: url });
    }
  }, [url, player]);
  return (
    <View style={styles.card}>
      <AudioControls player={player} fallbackDurationMs={durationMs} label={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.cream, borderRadius: radii.lg, padding: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  play: {
    width: 48,
    height: 48,
    borderRadius: radii.full,
    backgroundColor: colors.moss,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playPressed: { backgroundColor: colors.mossDeep },
  disabled: { opacity: 0.5 },
  middle: { flex: 1, gap: 2 },
  scrubArea: { height: minTouch - 12, justifyContent: 'center' },
  track: { height: 4, borderRadius: radii.full, backgroundColor: colors.sand, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.moss },
  knob: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: radii.full,
    backgroundColor: colors.moss,
    borderWidth: 2,
    borderColor: colors.ivory,
  },
  times: { flexDirection: 'row', justifyContent: 'space-between' },
});

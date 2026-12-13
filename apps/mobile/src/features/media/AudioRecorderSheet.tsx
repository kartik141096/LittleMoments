import Feather from '@expo/vector-icons/Feather';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioRecorder,
  useAudioRecorderState,
  type RecordingOptions,
} from 'expo-audio';
import { File } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, Platform } from 'react-native';
import { Button } from '@/components/Button';
import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import type { LocalMediaFile } from '@/stores/uploadStore';
import { colors, radii, spacing } from '@/theme';
import { formatDuration, validateMediaFile } from '@/utils/media';
import { AudioControls } from './AudioPlayerCard';
import { fileSizeOf } from './fileInfo';
import { canOpenSettings, openSettings } from './pickMedia';

type Phase = 'idle' | 'recording' | 'paused' | 'stopped' | 'denied';

/**
 * Browsers: prefer AAC-in-MP4 (Chrome/Edge/Safari) so voice notes recorded on the web also play
 * in the iPhone app; fall back to WebM/Opus (e.g. Firefox), which the API also accepts.
 */
function preferredWebMime(): string | undefined {
  if (Platform.OS !== 'web' || typeof MediaRecorder === 'undefined') return undefined;
  const candidates = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
  return candidates.find((t) => MediaRecorder.isTypeSupported(t));
}

const WEB_MIME = preferredWebMime();
const RECORDING_OPTIONS: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  isMeteringEnabled: true,
  web: { mimeType: WEB_MIME, bitsPerSecond: 128000 },
};
/** Native recordings are AAC in an MPEG-4 container (.m4a). */
const RECORDING_MIME = 'audio/mp4';
const BARS = 24;

function LevelMeter({ level, active }: { level: number; active: boolean }) {
  // A gentle, symmetric bar meter. `level` is 0..1.
  return (
    <View style={styles.meter} aria-hidden>
      {Array.from({ length: BARS }).map((_, i) => {
        const centre = 1 - Math.abs(i - (BARS - 1) / 2) / (BARS / 2);
        const h = 6 + (active ? level * 46 * (0.35 + 0.65 * centre) : 0);
        return <View key={i} style={[styles.meterBar, { height: h, backgroundColor: active ? colors.moss : colors.sand }]} />;
      })}
    </View>
  );
}

export function AudioRecorderSheet({
  visible,
  onClose,
  onAttach,
}: {
  visible: boolean;
  onClose: () => void;
  onAttach: (file: LocalMediaFile) => void;
}) {
  const recorder = useAudioRecorder(RECORDING_OPTIONS);
  const state = useAudioRecorderState(recorder, 100);
  const player = useAudioPlayer(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [deniedReason, setDeniedReason] = useState<'blocked' | 'insecure'>('blocked');
  const [uri, setUri] = useState<string | null>(null);
  const [durationMs, setDurationMs] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const level = state.metering != null ? Math.max(0, Math.min(1, (state.metering + 60) / 60)) : state.isRecording ? 0.3 : 0;

  const discardFile = (fileUri: string | null) => {
    if (!fileUri) return;
    try {
      const f = new File(fileUri);
      if (f.exists) f.delete();
    } catch {
      // ignore
    }
  };

  const reset = () => {
    player.pause();
    setPhase('idle');
    setUri(null);
    setDurationMs(0);
    setError(null);
  };

  useEffect(() => {
    if (!visible) return;
    reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const start = async () => {
    setError(null);
    // Browsers only expose the microphone on secure pages (https:// or localhost).
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.isSecureContext === false) {
      setDeniedReason('insecure');
      setPhase('denied');
      return;
    }
    let granted = false;
    try {
      granted = (await requestRecordingPermissionsAsync()).granted;
    } catch {
      granted = false;
    }
    if (!granted) {
      setDeniedReason('blocked');
      setPhase('denied');
      return;
    }
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
      setPhase('recording');
    } catch {
      setError('We couldn’t start recording. Please try again.');
    }
  };

  const pause = () => {
    recorder.pause();
    setPhase('paused');
  };

  const resume = () => {
    recorder.record();
    setPhase('recording');
  };

  const stop = async () => {
    const elapsed = state.durationMillis;
    try {
      await recorder.stop();
    } catch {
      // stop() can throw if already stopped; the uri is still valid.
    }
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
    void Haptics.selectionAsync().catch(() => undefined);
    const fileUri = recorder.uri;
    if (!fileUri) {
      setError('That recording couldn’t be saved. Please try again.');
      setPhase('idle');
      return;
    }
    setUri(fileUri);
    setDurationMs(elapsed);
    player.replace({ uri: fileUri });
    setPhase('stopped');
  };

  const deleteRecording = () => {
    discardFile(uri);
    reset();
  };

  const attach = async () => {
    if (!uri) return;
    let mimeType = RECORDING_MIME;
    let sizeBytes = fileSizeOf(uri);
    if (Platform.OS === 'web') {
      // The recording is a blob: URL — read its real type and size.
      try {
        const blob = await (await fetch(uri)).blob();
        sizeBytes = blob.size;
        mimeType = (blob.type || WEB_MIME || 'audio/webm').split(';')[0]!.trim();
      } catch {
        setError('We couldn’t read that recording. Please try again.');
        return;
      }
    }
    const result = validateMediaFile({ mimeType, sizeBytes, expectedKind: 'AUDIO' });
    if (!result.ok) {
      setError(result.message);
      return;
    }
    player.pause();
    onAttach({
      uri,
      kind: 'AUDIO',
      mimeType: result.mimeType,
      sizeBytes: result.sizeBytes,
      fileName: `voice-note-${Date.now()}.${result.mimeType === 'audio/webm' ? 'webm' : 'm4a'}`,
      durationMs,
    });
    setUri(null);
    onClose();
  };

  const cancel = async () => {
    if (phase === 'recording' || phase === 'paused') {
      try {
        await recorder.stop();
      } catch {
        // ignore
      }
      discardFile(recorder.uri);
      await setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
    } else if (phase === 'stopped') {
      discardFile(uri);
    }
    player.pause();
    onClose();
  };

  const recordingActive = phase === 'recording' || phase === 'paused';
  const elapsed = phase === 'stopped' ? durationMs : state.durationMillis;

  return (
    <Sheet visible={visible} onClose={cancel} title="Record a voice note" dismissable={!recordingActive} scroll={false}>
      <View style={styles.body}>
        {phase === 'denied' ? (
          <View style={styles.centre}>
            <Text variant="body" color="inkSoft" align="center">
              {deniedReason === 'insecure'
                ? 'Recording in the browser needs a secure connection. Open Little Moments over https:// (or at localhost on this computer) to record voice notes.'
                : canOpenSettings
                  ? 'Little Moments needs microphone access to record. You can turn it on in Settings.'
                  : 'Your browser is blocking the microphone. Allow it from the site settings next to the address bar, then try again.'}
            </Text>
            {deniedReason === 'insecure' ? null : canOpenSettings ? (
              <Button label="Open Settings" variant="secondary" onPress={openSettings} />
            ) : (
              <Button label="Try again" variant="secondary" onPress={() => void start()} />
            )}
          </View>
        ) : (
          <>
            <Text
              variant="display"
              align="center"
              accessibilityRole="timer"
              accessibilityLabel={`Elapsed ${formatDuration(elapsed)}`}
            >
              {formatDuration(elapsed)}
            </Text>
            <Text variant="caption" color="mist" align="center">
              {phase === 'recording'
                ? 'Recording…'
                : phase === 'paused'
                  ? 'Paused'
                  : phase === 'stopped'
                    ? 'Listen back, then attach it to your memory.'
                    : 'Capture a giggle, a first word, or a bedtime song.'}
            </Text>

            {phase === 'stopped' ? (
              <View style={styles.preview}>
                <AudioControls player={player} fallbackDurationMs={durationMs} label="Recording" />
              </View>
            ) : (
              <LevelMeter level={level} active={phase === 'recording'} />
            )}

            {error ? (
              <Text variant="caption" color="danger" align="center">
                {error}
              </Text>
            ) : null}

            <View style={styles.controls}>
              {phase === 'idle' ? (
                <RoundButton icon="mic" label="Start recording" onPress={start} primary />
              ) : null}
              {recordingActive ? (
                <>
                  {phase === 'recording' ? (
                    <RoundButton icon="pause" label="Pause recording" onPress={pause} />
                  ) : (
                    <RoundButton icon="mic" label="Resume recording" onPress={resume} />
                  )}
                  <RoundButton icon="square" label="Stop recording" onPress={stop} primary />
                </>
              ) : null}
              {phase === 'stopped' ? (
                <RoundButton icon="trash-2" label="Delete recording" onPress={deleteRecording} />
              ) : null}
            </View>

            {phase === 'stopped' ? <Button label="Attach to memory" icon="paperclip" onPress={attach} /> : null}
            {recordingActive ? <Button label="Discard" variant="ghost" onPress={cancel} /> : null}
          </>
        )}
      </View>
    </Sheet>
  );
}

function RoundButton({
  icon,
  label,
  onPress,
  primary,
}: {
  icon: keyof typeof Feather.glyphMap;
  label: string;
  onPress: () => void;
  primary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.round,
        primary ? styles.roundPrimary : styles.roundSecondary,
        pressed && (primary ? styles.roundPrimaryPressed : styles.roundSecondaryPressed),
      ]}
    >
      <Feather name={icon} size={26} color={primary ? colors.white : colors.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md, paddingTop: spacing.sm },
  centre: { gap: spacing.md, paddingVertical: spacing.lg },
  meter: { height: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  meterBar: { width: 4, borderRadius: radii.full },
  preview: { backgroundColor: colors.cream, borderRadius: radii.lg, padding: spacing.md },
  controls: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xl, paddingVertical: spacing.sm },
  round: { width: 72, height: 72, borderRadius: radii.full, alignItems: 'center', justifyContent: 'center' },
  roundPrimary: { backgroundColor: colors.moss, borderWidth: 6, borderColor: colors.peachHalo },
  roundPrimaryPressed: { backgroundColor: colors.mossDeep },
  roundSecondary: { backgroundColor: colors.cream, borderWidth: 1, borderColor: colors.sand },
  roundSecondaryPressed: { backgroundColor: colors.sand },
});

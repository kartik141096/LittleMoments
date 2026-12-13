import { useVideoPlayer, VideoView } from 'expo-video';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '@/theme';

/** Inline video player with native controls. */
export function VideoPlayer({ url, style, autoPlay }: { url: string; style?: StyleProp<ViewStyle>; autoPlay?: boolean }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
    if (autoPlay) p.play();
  });
  return (
    <VideoView
      player={player}
      style={[styles.video, style]}
      contentFit="contain"
      nativeControls
      fullscreenOptions={{ enable: true }}
      allowsPictureInPicture={false}
      accessibilityLabel="Video"
    />
  );
}

const styles = StyleSheet.create({
  video: { width: '100%', aspectRatio: 16 / 9, backgroundColor: colors.ink },
});

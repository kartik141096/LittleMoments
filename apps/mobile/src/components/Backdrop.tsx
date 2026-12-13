import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAmbientStore } from '@/stores/ambientStore';
import { useAuthStore } from '@/stores/authStore';
import { colors } from '@/theme';
import { useGlassMode } from '@/theme/GlassModeProvider';

/**
 * Deep backdrop behind every screen. When the child has photos, their latest memory photo is
 * shown heavily blurred and dimmed — glass frosting a real photo is what makes it read as glass.
 * Otherwise a calm deep gradient. Only shown while signed in (never on the sign-in screens).
 */
export const Backdrop = memo(function Backdrop() {
  const mode = useGlassMode();
  const signedIn = useAuthStore((s) => s.status === 'signedIn');
  const photo = useAmbientStore((s) => s.photo);
  const showPhoto = signedIn && !!photo && mode !== 'solid';

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={['#151824', colors.ivory, '#08090C']} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
      {showPhoto ? (
        <>
          <Image
            source={{ uri: photo.uri, cacheKey: photo.cacheKey }}
            blurRadius={36}
            contentFit="cover"
            transition={400}
            style={[StyleSheet.absoluteFill, styles.photo]}
            accessible={false}
          />
          {/* Dim towards the bottom so text and controls stay legible. */}
          <LinearGradient
            colors={['rgba(8,9,12,0.55)', 'rgba(8,9,12,0.68)', 'rgba(8,9,12,0.88)']}
            locations={[0, 0.5, 1]}
            style={StyleSheet.absoluteFill}
          />
        </>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  photo: { opacity: 0.9 },
});

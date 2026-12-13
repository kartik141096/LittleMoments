import { Fraunces_400Regular } from '@expo-google-fonts/fraunces/400Regular';
import { Fraunces_400Regular_Italic } from '@expo-google-fonts/fraunces/400Regular_Italic';
import { Fraunces_500Medium } from '@expo-google-fonts/fraunces/500Medium';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { focusManager, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { SplashScreen, Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { queryClient } from '@/api/queryClient';
import { ToastHost } from '@/components/Toast';
import { useChildren } from '@/features/children/hooks';
import { useAuthStore } from '@/stores/authStore';
import { colors } from '@/theme';
import { GlassModeProvider } from '@/theme/GlassModeProvider';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

// Refetch stale queries when the app returns to the foreground.
AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));

/** Routes reachable regardless of session (policy text, app downloads). */
const PUBLIC_GROUPS = new Set(['legal', 'get-app']);

type Area = 'auth' | 'onboarding' | 'app';

function useArea(): Area | null {
  const status = useAuthStore((s) => s.status);
  const children = useChildren();
  if (status === 'loading') return null;
  if (status === 'signedOut') return 'auth';
  if (children.isPending) return null;
  // If the children list fails to load (e.g. offline), let the app shell show its own error states.
  if (children.isError) return 'app';
  return (children.data?.length ?? 0) > 0 ? 'app' : 'onboarding';
}

function NavigationGate() {
  const area = useArea();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!area) return;
    const segs = segments as string[];
    const first = segs[0];
    if (first && PUBLIC_GROUPS.has(first)) return;

    if (area === 'auth') {
      if (first !== '(auth)') router.replace('/welcome');
    } else if (area === 'onboarding') {
      if (first !== '(onboarding)') router.replace('/intro');
    } else if (first === '(auth)' || first === '(onboarding)') {
      router.replace('/');
    }
  }, [area, segments, router]);

  useEffect(() => {
    if (area) void SplashScreen.hideAsync().catch(() => undefined);
  }, [area]);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.ivory },
        animation: 'fade_from_bottom',
      }}
    >
      <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
      <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
      <Stack.Screen name="(onboarding)" options={{ animation: 'fade' }} />
      <Stack.Screen name="memory/new" options={{ presentation: 'modal', gestureEnabled: false, animation: 'slide_from_bottom' }} />
      <Stack.Screen name="memory/[id]" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="memory/edit/[id]" options={{ presentation: 'modal', gestureEnabled: false, animation: 'slide_from_bottom' }} />
      <Stack.Screen name="letter/new" options={{ presentation: 'modal', gestureEnabled: false, animation: 'slide_from_bottom' }} />
      <Stack.Screen name="letter/[id]" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="letter/edit/[id]" options={{ presentation: 'modal', gestureEnabled: false, animation: 'slide_from_bottom' }} />
      <Stack.Screen name="gallery" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="child/[id]/edit" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="settings" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="legal" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="get-app" options={{ animation: 'slide_from_right' }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Fraunces_400Regular,
    Fraunces_400Regular_Italic,
    Fraunces_500Medium,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
  });

  useEffect(() => {
    void useAuthStore.getState().bootstrap();
  }, []);

  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.ivory }}>
      <SafeAreaProvider>
        <GlassModeProvider>
          <QueryClientProvider client={queryClient}>
            <StatusBar style="light" />
            <NavigationGate />
            <ToastHost />
          </QueryClientProvider>
        </GlassModeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

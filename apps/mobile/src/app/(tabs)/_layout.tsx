import { Tabs } from 'expo-router';
import { useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomTabBar, tabBarBottomGap } from '@/components/BottomTabBar';
import { TAB_BAR_HEIGHT, TabBarInsetContext } from '@/components/tabBarInset';
import { SIDEBAR_WIDTH, useIsDesktop } from '@/hooks/useLayout';
import { colors, spacing } from '@/theme';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const desktop = useIsDesktop();
  // Content scrolls underneath the floating glass bar (phones) or sits beside the glass sidebar
  // (desktop); screens pad themselves by this much.
  const inset = useMemo(
    () =>
      desktop
        ? { bottom: spacing.xl, left: SIDEBAR_WIDTH + spacing.md * 2 }
        : { bottom: TAB_BAR_HEIGHT + tabBarBottomGap(insets.bottom) + spacing.lg, left: 0 },
    [desktop, insets.bottom],
  );
  return (
    <TabBarInsetContext.Provider value={inset}>
      <Tabs
        tabBar={(props) => <BottomTabBar {...props} />}
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.ivory } }}
      >
        <Tabs.Screen name="index" options={{ title: 'Home' }} />
        <Tabs.Screen name="timeline" options={{ title: 'Timeline' }} />
        <Tabs.Screen name="capture" options={{ title: 'Capture' }} />
        <Tabs.Screen name="letters" options={{ title: 'Letters' }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      </Tabs>
    </TabBarInsetContext.Provider>
  );
}

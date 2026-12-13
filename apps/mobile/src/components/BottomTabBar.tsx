import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { router, type Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radii, spacing } from '@/theme';
import { Glass } from './Glass';
import { Logo } from './Logo';
import { SIDEBAR_WIDTH, useIsDesktop } from '@/hooks/useLayout';
import { TAB_BAR_HEIGHT } from './tabBarInset';
import { Text } from './Text';

type TabBarRenderer = NonNullable<ComponentProps<typeof Tabs>['tabBar']>;
export type TabBarProps = Parameters<TabBarRenderer>[0];

const ICONS: Record<string, keyof typeof Feather.glyphMap> = {
  index: 'home',
  timeline: 'book-open',
  letters: 'mail',
  profile: 'user',
};

const LABELS: Record<string, string> = {
  index: 'Home',
  timeline: 'Timeline',
  letters: 'Letters',
  profile: 'Profile',
};

export function openCapture(mode?: 'photo' | 'video' | 'audio' | 'write' | 'camera') {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  router.push(mode ? { pathname: '/memory/new', params: { mode } } : '/memory/new');
}

/** Bottom gap between the floating bar and the screen edge. */
export function tabBarBottomGap(safeBottom: number): number {
  return Math.max(safeBottom, spacing.md);
}

/**
 * Floating Liquid Glass tab bar: a capsule hovering above the content with four tabs and a
 * tinted glass Capture button in the centre. Positioned absolutely; tab screens reserve space
 * via `TabBarInsetContext`.
 */
export function BottomTabBar(props: TabBarProps) {
  const desktop = useIsDesktop();
  return desktop ? <Sidebar {...props} /> : <FloatingBar {...props} />;
}

function FloatingBar({ state, navigateToTab }: TabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: tabBarBottomGap(insets.bottom) }]}>
      <Glass style={styles.bar} strong blurSource="active" accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          if (route.name === 'capture') {
            return (
              <View key={route.key} style={styles.slot}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Capture a new memory"
                  accessibilityHint="Opens the capture screen"
                  onPress={() => openCapture()}
                  testID="tab-capture"
                  style={({ pressed }) => [pressed && styles.pressed]}
                >
                  <Glass style={styles.capture} tint={colors.moss} blurSource="active" interactive flat>
                    <Feather name="plus" size={26} color={colors.white} />
                  </Glass>
                </Pressable>
              </View>
            );
          }
          const focused = state.index === index;
          const icon = ICONS[route.name] ?? 'circle';
          const label = LABELS[route.name] ?? route.name;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              testID={`tab-${route.name}`}
              onPress={() => {
                if (!focused) {
                  void Haptics.selectionAsync().catch(() => undefined);
                  navigateToTab(route.key);
                }
              }}
              style={styles.slot}
            >
              <View style={styles.tab}>
                {/* Always mounted and pre-rounded; only its opacity changes. Toggling a background
                    on/off can make Android drop the rounded corners when a tab is revisited. */}
                <View pointerEvents="none" style={[styles.pill, { opacity: focused ? 1 : 0 }]} />
                <Feather name={icon} size={21} color={focused ? colors.moss : colors.inkSoft} />
                <Text variant="caption" color={focused ? 'moss' : 'inkSoft'} style={styles.label} numberOfLines={1} capScale>
                  {label}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </Glass>
    </View>
  );
}

// Exact half-height radii: Android can draw `borderRadius: 999` as square corners when a
// view with a background/border re-renders (e.g. on selection), so capsules use precise radii.
/** Desktop: a tall glass sidebar with the brand, a "New memory" button and the sections. */
function Sidebar({ state, navigateToTab }: TabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.sideWrap, { top: insets.top + spacing.md }]}>
      <Glass style={styles.side} strong blurSource="active" accessibilityRole="tablist">
        <View style={styles.brand}>
          <Logo size={34} />
          <Text variant="title3" accessibilityRole="header">
            Little Moments
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="New memory"
          onPress={() => openCapture()}
          testID="sidebar-capture"
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <Glass style={styles.newMemory} tint={colors.moss} interactive flat>
            <Feather name="plus" size={20} color={colors.white} />
            <Text variant="title3" color="white">
              New memory
            </Text>
          </Glass>
        </Pressable>
        <View style={styles.sideNav}>
          {state.routes.map((route, index) => {
            if (route.name === 'capture') return null;
            const focused = state.index === index;
            const label = LABELS[route.name] ?? route.name;
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={label}
                testID={`sidebar-${route.name}`}
                onPress={() => {
                  if (!focused) navigateToTab(route.key);
                }}
                style={({ hovered }: { hovered?: boolean }) => [styles.sideItem, hovered && !focused && styles.sideHover]}
              >
                {/* Always mounted and pre-rounded; only opacity changes (see FloatingBar). */}
                <View pointerEvents="none" style={[styles.sidePill, { opacity: focused ? 1 : 0 }]} />
                <Feather name={ICONS[route.name] ?? 'circle'} size={20} color={focused ? colors.moss : colors.inkSoft} />
                <Text variant="callout" color={focused ? 'ink' : 'inkSoft'}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Glass>
    </View>
  );
}

const CAPTURE = 50;
const SIDE_ITEM = 44;
const TAB_PILL = TAB_BAR_HEIGHT - 12;

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.md, right: spacing.md, alignItems: 'center' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    height: TAB_BAR_HEIGHT,
    borderRadius: TAB_BAR_HEIGHT / 2,
    paddingHorizontal: spacing.xxs + 2,
  },
  slot: { flex: 1, alignItems: 'center', justifyContent: 'center', height: '100%' },
  tab: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    height: TAB_PILL,
    alignSelf: 'stretch',
    borderRadius: TAB_PILL / 2,
  },
  pill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    borderRadius: TAB_PILL / 2,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  label: { fontSize: 10, lineHeight: 13, fontWeight: '600' },
  capture: {
    width: CAPTURE,
    height: CAPTURE,
    borderRadius: CAPTURE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { transform: [{ scale: 0.97 }] },
  sideWrap: { position: 'absolute', left: spacing.md, bottom: spacing.md, width: SIDEBAR_WIDTH },
  side: { flex: 1, borderRadius: radii.xl, padding: spacing.md, gap: spacing.lg },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.xxs, paddingTop: spacing.xs },
  newMemory: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    height: 48,
    borderRadius: 24,
  },
  sideNav: { gap: spacing.xxs },
  sideItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: SIDE_ITEM,
    paddingHorizontal: spacing.md,
    borderRadius: SIDE_ITEM / 2,
  },
  sideHover: { backgroundColor: 'rgba(255,255,255,0.06)' },
  sidePill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    borderRadius: SIDE_ITEM / 2,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
});

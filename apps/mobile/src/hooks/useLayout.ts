import { useWindowDimensions } from 'react-native';
import { useTabBarInset } from '@/components/tabBarInset';

/** Window width from which the app switches to the desktop layout (sidebar + centred column). */
export const DESKTOP_MIN_WIDTH = 960;
/** Maximum width of the main content column on large screens. */
export const CONTENT_MAX_WIDTH = 880;
/** Width of the desktop glass sidebar (excluding its outer margin). */
export const SIDEBAR_WIDTH = 248;

export function useIsDesktop(): boolean {
  return useWindowDimensions().width >= DESKTOP_MIN_WIDTH;
}

/**
 * Layout facts for the current screen: whether we're on a desktop-sized window, and how wide the
 * content column is (window minus the sidebar, capped at CONTENT_MAX_WIDTH).
 */
export function useLayout() {
  const { width, height } = useWindowDimensions();
  const inset = useTabBarInset();
  const desktop = width >= DESKTOP_MIN_WIDTH;
  const contentWidth = Math.min(width - inset.left, desktop ? CONTENT_MAX_WIDTH : width);
  return { desktop, width, height, contentWidth, inset };
}

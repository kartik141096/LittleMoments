import { createContext, useContext } from 'react';

/**
 * Space taken by the tab navigation over tab screens: the floating glass bar at the bottom on
 * phones, or the glass sidebar on the left on desktop. Provided by the (tabs) layout; zero
 * everywhere else (modals, stacks).
 */
export interface TabBarInset {
  bottom: number;
  left: number;
}

export const TabBarInsetContext = createContext<TabBarInset>({ bottom: 0, left: 0 });

export function useTabBarInset(): TabBarInset {
  return useContext(TabBarInsetContext);
}

/** Visual height of the floating bar itself (excluding the safe-area gap below it). */
export const TAB_BAR_HEIGHT = 66;

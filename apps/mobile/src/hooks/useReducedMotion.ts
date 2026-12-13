import { useReducedMotion as useReanimatedReducedMotion } from 'react-native-reanimated';

/** True when the user has asked the system to reduce motion. */
export function useReducedMotion(): boolean {
  return useReanimatedReducedMotion();
}

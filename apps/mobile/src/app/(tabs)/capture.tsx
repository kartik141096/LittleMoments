import { Redirect } from 'expo-router';

/**
 * The centre tab never shows its own screen: the custom tab bar opens the capture modal
 * (`/memory/new`) instead. If this route is reached directly (e.g. a deep link), forward it.
 */
export default function CaptureTab() {
  return <Redirect href="/memory/new" />;
}

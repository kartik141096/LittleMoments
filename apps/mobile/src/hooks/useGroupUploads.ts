import { useShallow } from 'zustand/react/shallow';
import { selectGroupItems, useUploadStore, type UploadItem } from '@/stores/uploadStore';

/** Stable list of a form's uploads (re-renders only when an item in the group changes). */
export function useGroupUploads(groupId: string): UploadItem[] {
  return useUploadStore(useShallow((s) => selectGroupItems(s, groupId)));
}

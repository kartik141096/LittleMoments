import type { ChildDto } from '@little-moments/shared';
import { useQueryClient } from '@tanstack/react-query';
import { childrenApi } from '@/api/children';
import { queryKeys } from '@/api/queryKeys';
import { toast, useUiStore } from '@/stores/uiStore';
import { uploadFileNow } from '@/stores/uploadStore';
import type { ChildFormValues } from './ChildProfileForm';

/**
 * Create or update a child. A new photo needs a childId to upload against, so for a new child
 * we create the profile first, then upload the avatar and PATCH `avatarAssetId`.
 */
export function useSaveChild() {
  const qc = useQueryClient();
  const setActiveChildId = useUiStore((s) => s.setActiveChildId);

  return async ({ values, childId }: { values: ChildFormValues; childId?: string }): Promise<ChildDto> => {
    const base = {
      name: values.name.trim(),
      dateOfBirth: values.dateOfBirth,
      nickname: values.nickname.trim() || undefined,
      description: values.description.trim() || undefined,
    };
    let child = childId
      ? await childrenApi.update(childId, {
          ...base,
          // Send empty strings so cleared optional fields are cleared on the server.
          nickname: values.nickname.trim(),
          description: values.description.trim(),
          ...(values.removePhoto ? { avatarAssetId: null } : {}),
        })
      : await childrenApi.create(base);

    if (values.photo) {
      try {
        const asset = await uploadFileNow(child.id, values.photo, { purpose: 'avatar' });
        child = await childrenApi.update(child.id, { avatarAssetId: asset.id });
      } catch {
        toast('We couldn’t upload the photo just now. You can add it from the profile later.', 'error');
      }
    }

    qc.setQueryData<ChildDto[]>(queryKeys.children, (list) => {
      const current = list ?? [];
      return current.some((c) => c.id === child.id)
        ? current.map((c) => (c.id === child.id ? child : c))
        : [...current, child];
    });
    qc.setQueryData(queryKeys.child(child.id), child);
    if (!childId) setActiveChildId(child.id);
    void qc.invalidateQueries({ queryKey: queryKeys.home(child.id) });
    return child;
  };
}

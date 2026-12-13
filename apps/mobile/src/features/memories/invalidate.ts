import { queryClient } from '@/api/queryClient';
import { queryKeys } from '@/api/queryKeys';

/** Refresh everything that shows memories for a child after a create/update/delete. */
export async function invalidateChildMemories(childId: string, memoryId?: string) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.memories(childId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.home(childId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.galleryAll(childId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.tags(childId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.storage }),
    memoryId ? queryClient.invalidateQueries({ queryKey: queryKeys.memory(memoryId) }) : Promise.resolve(),
  ]);
}

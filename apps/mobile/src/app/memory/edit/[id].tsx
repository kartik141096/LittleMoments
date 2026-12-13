import { tagDisplayName } from '@little-moments/shared';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef } from 'react';
import { memoriesApi } from '@/api/memories';
import { queryClient } from '@/api/queryClient';
import { queryKeys } from '@/api/queryKeys';
import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useActiveChild } from '@/features/children/hooks';
import { invalidateChildMemories } from '@/features/memories/invalidate';
import { MemoryForm } from '@/features/memories/MemoryForm';
import { toast } from '@/stores/uiStore';
import { useUploadStore } from '@/stores/uploadStore';

export default function EditMemoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const memory = useQuery({ queryKey: queryKeys.memory(id), queryFn: () => memoriesApi.get(id), enabled: !!id });
  const { children } = useActiveChild();
  const groupId = useRef(`edit-${id}-${Date.now().toString(36)}`).current;
  const clearGroup = useUploadStore((s) => s.clearGroup);
  const discardGroup = useUploadStore((s) => s.discardGroup);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (memory.isPending || memory.isError) {
    return (
      <Screen header={<ScreenHeader leading="close" title="Edit memory" />}>
        {memory.isPending ? (
          <LoadingState variant="detail" />
        ) : (
          <ErrorState error={memory.error} title="This memory didn’t load" onRetry={() => void memory.refetch()} />
        )}
      </Screen>
    );
  }

  const m = memory.data;
  const childName = children.find((c) => c.id === m.childId)?.name ?? 'your child';

  return (
    <MemoryForm
      mode="edit"
      childId={m.childId}
      childName={childName}
      groupId={groupId}
      initial={{
        title: m.title,
        story: m.story,
        occurredAt: m.occurredAt,
        tags: m.tags.map((t) => tagDisplayName(t.name)),
        location: m.location,
        attachments: m.attachments,
      }}
      onClose={() => {
        discardGroup(groupId);
        close();
      }}
      onSubmit={async (values) => {
        const updated = await memoriesApi.update(m.id, {
          // Empty strings clear the title/story on the server.
          title: values.title,
          story: values.story,
          occurredAt: values.occurredAt,
          tags: values.tags,
          location: values.location,
          attachmentIds: values.attachmentIds,
        });
        clearGroup(groupId);
        queryClient.setQueryData(queryKeys.memory(m.id), updated);
        void invalidateChildMemories(m.childId, m.id);
        toast('Your changes are saved.', 'success');
        close();
      }}
    />
  );
}

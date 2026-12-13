import { router, useLocalSearchParams } from 'expo-router';
import { useRef } from 'react';
import { memoriesApi } from '@/api/memories';
import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useActiveChild } from '@/features/children/hooks';
import { invalidateChildMemories } from '@/features/memories/invalidate';
import { MemoryForm, type CaptureMode } from '@/features/memories/MemoryForm';
import { toast } from '@/stores/uiStore';
import { useUploadStore } from '@/stores/uploadStore';

const MODES: CaptureMode[] = ['photo', 'video', 'audio', 'write', 'camera'];

export default function NewMemoryScreen() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const mode = MODES.find((m) => m === params.mode);
  const { child, isLoading } = useActiveChild();
  const groupId = useRef(`capture-${Date.now().toString(36)}`).current;
  const clearGroup = useUploadStore((s) => s.clearGroup);
  const discardGroup = useUploadStore((s) => s.discardGroup);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (!child) {
    return (
      <Screen header={<ScreenHeader leading="close" />}>
        {isLoading ? <LoadingState variant="detail" /> : <ErrorState title="We couldn’t open the journal" onRetry={close} />}
      </Screen>
    );
  }

  return (
    <MemoryForm
      mode="create"
      childId={child.id}
      childName={child.name}
      groupId={groupId}
      initialAction={mode}
      onClose={() => {
        discardGroup(groupId);
        close();
      }}
      onSubmit={async (values) => {
        const memory = await memoriesApi.create(child.id, {
          title: values.title || undefined,
          story: values.story || undefined,
          occurredAt: values.occurredAt,
          attachmentIds: values.attachmentIds,
          tags: values.tags,
          visibility: 'PRIVATE',
          location: values.location ?? undefined,
        });
        clearGroup(groupId);
        void invalidateChildMemories(child.id, memory.id);
        toast(`Saved to ${child.name}’s journal.`, 'success');
        close();
      }}
    />
  );
}

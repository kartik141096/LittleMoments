import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef } from 'react';
import { lettersApi } from '@/api/letters';
import { queryClient } from '@/api/queryClient';
import { queryKeys } from '@/api/queryKeys';
import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useActiveChild } from '@/features/children/hooks';
import { invalidateLetters } from '@/features/letters/invalidate';
import { LetterForm } from '@/features/letters/LetterForm';
import { toast } from '@/stores/uiStore';
import { useUploadStore } from '@/stores/uploadStore';

export default function EditLetterScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const letter = useQuery({ queryKey: queryKeys.letter(id), queryFn: () => lettersApi.get(id), enabled: !!id });
  const { children } = useActiveChild();
  const groupId = useRef(`letter-edit-${id}-${Date.now().toString(36)}`).current;
  const clearGroup = useUploadStore((s) => s.clearGroup);
  const discardGroup = useUploadStore((s) => s.discardGroup);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/letters'));

  const child = letter.data ? children.find((c) => c.id === letter.data.childId) : undefined;

  if (letter.isPending || letter.isError || !child) {
    return (
      <Screen header={<ScreenHeader leading="close" title="Edit letter" />}>
        {letter.isError ? (
          <ErrorState error={letter.error} title="This letter didn’t load" onRetry={() => void letter.refetch()} />
        ) : (
          <LoadingState variant="detail" />
        )}
      </Screen>
    );
  }

  const l = letter.data;
  return (
    <LetterForm
      mode="edit"
      child={child}
      groupId={groupId}
      initial={l}
      onClose={() => {
        discardGroup(groupId);
        close();
      }}
      onSubmit={async (values) => {
        const updated = await lettersApi.update(l.id, values);
        clearGroup(groupId);
        queryClient.setQueryData(queryKeys.letter(l.id), updated);
        void invalidateLetters(l.childId, l.id);
        toast('Your changes are saved.', 'success');
        close();
      }}
    />
  );
}

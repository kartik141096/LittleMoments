import { router } from 'expo-router';
import { useRef } from 'react';
import { lettersApi } from '@/api/letters';
import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useActiveChild } from '@/features/children/hooks';
import { invalidateLetters } from '@/features/letters/invalidate';
import { LetterForm } from '@/features/letters/LetterForm';
import { opensLabel } from '@/features/letters/unlock';
import { toast } from '@/stores/uiStore';
import { useUploadStore } from '@/stores/uploadStore';

export default function NewLetterScreen() {
  const { child, isLoading } = useActiveChild();
  const groupId = useRef(`letter-${Date.now().toString(36)}`).current;
  const clearGroup = useUploadStore((s) => s.clearGroup);
  const discardGroup = useUploadStore((s) => s.discardGroup);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/letters'));

  if (!child) {
    return (
      <Screen header={<ScreenHeader leading="close" />}>
        {isLoading ? <LoadingState variant="detail" /> : <ErrorState title="We couldn’t open the journal" onRetry={close} />}
      </Screen>
    );
  }

  return (
    <LetterForm
      mode="create"
      child={child}
      groupId={groupId}
      onClose={() => {
        discardGroup(groupId);
        close();
      }}
      onSubmit={async (values) => {
        const letter = await lettersApi.create(child.id, values);
        clearGroup(groupId);
        void invalidateLetters(child.id, letter.id);
        toast(
          letter.sealed ? `Sealed. ${child.name} can open it on ${opensLabel(letter.unlock, child.name)}.` : `Your letter to ${child.name} is saved.`,
          'success',
        );
        close();
      }}
    />
  );
}

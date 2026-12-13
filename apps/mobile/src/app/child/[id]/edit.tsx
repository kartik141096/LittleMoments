import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { childrenApi } from '@/api/children';
import { queryKeys } from '@/api/queryKeys';
import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ChildProfileForm, type ChildFormValues } from '@/features/children/ChildProfileForm';
import { useSaveChild } from '@/features/children/useSaveChild';
import { toast } from '@/stores/uiStore';

export default function EditChildScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const child = useQuery({ queryKey: queryKeys.child(id), queryFn: () => childrenApi.get(id), enabled: !!id });
  const save = useSaveChild();
  const [saving, setSaving] = useState(false);

  const submit = async (values: ChildFormValues) => {
    setSaving(true);
    try {
      await save({ values, childId: id });
      toast('Profile updated.', 'success');
      if (router.canGoBack()) router.back();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen header={<ScreenHeader title="Child profile" />}>
      {child.isPending ? (
        <LoadingState variant="detail" />
      ) : child.isError ? (
        <ErrorState error={child.error} onRetry={() => void child.refetch()} />
      ) : child.data.myRole !== 'OWNER' ? (
        <ErrorState title="Only the journal’s owner can edit this profile" />
      ) : (
        <ChildProfileForm initial={child.data} submitLabel="Save changes" saving={saving} onSubmit={submit} />
      )}
    </Screen>
  );
}

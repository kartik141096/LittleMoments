import { useState } from 'react';
import { ChildProfileForm, type ChildFormValues } from '@/features/children/ChildProfileForm';
import { useSaveChild } from '@/features/children/useSaveChild';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { toast } from '@/stores/uiStore';

export default function OnboardingChildProfileScreen() {
  const save = useSaveChild();
  const [saving, setSaving] = useState(false);

  const submit = async (values: ChildFormValues) => {
    setSaving(true);
    try {
      const child = await save({ values });
      toast(`Welcome, ${child.name}. Your journal is ready.`, 'success');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen header={<ScreenHeader />}>
      <ChildProfileForm
        heading="Who is this journal for?"
        intro="Tell us a little about your child. You can change any of this later."
        submitLabel="Open the journal"
        saving={saving}
        onSubmit={submit}
      />
    </Screen>
  );
}

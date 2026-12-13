import type { UserPreferencesDto } from '@little-moments/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';
import { errorMessage } from '@/api/errors';
import { queryKeys } from '@/api/queryKeys';
import { usersApi } from '@/api/users';
import { ErrorState } from '@/components/ErrorState';
import { ListSection } from '@/components/ListRow';
import { LoadingState } from '@/components/LoadingState';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TagChip } from '@/components/TagChip';
import { Text } from '@/components/Text';
import { ToggleRow } from '@/components/ToggleRow';
import { toast } from '@/stores/uiStore';
import { spacing } from '@/theme';

const FREQUENCIES: { value: UserPreferencesDto['reminderFrequency']; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

export default function PreferencesScreen() {
  const qc = useQueryClient();
  const prefs = useQuery({ queryKey: queryKeys.preferences, queryFn: usersApi.preferences });

  const update = useMutation({
    mutationFn: (patch: Partial<UserPreferencesDto>) => usersApi.updatePreferences(patch),
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: queryKeys.preferences });
      const previous = qc.getQueryData<UserPreferencesDto>(queryKeys.preferences);
      if (previous) qc.setQueryData(queryKeys.preferences, { ...previous, ...patch });
      return { previous };
    },
    onError: (e, _patch, ctx) => {
      if (ctx?.previous) qc.setQueryData(queryKeys.preferences, ctx.previous);
      toast(errorMessage(e, 'That setting didn’t save. Please try again.'), 'error');
    },
    onSuccess: (data) => qc.setQueryData(queryKeys.preferences, data),
  });

  return (
    <Screen header={<ScreenHeader title="Notifications & reminders" />}>
      {prefs.isPending ? (
        <LoadingState variant="list" />
      ) : prefs.isError ? (
        <ErrorState error={prefs.error} onRetry={() => void prefs.refetch()} />
      ) : (
        <View style={styles.content}>
          <ListSection
            title="Gentle reminders"
            footer="Reminder delivery is coming soon. Your choice is saved now, so it’s ready when reminders arrive."
          >
            <View style={styles.chips}>
              {FREQUENCIES.map((f) => (
                <TagChip
                  key={f.value}
                  label={f.label}
                  selected={prefs.data.reminderFrequency === f.value}
                  onPress={() => update.mutate({ reminderFrequency: f.value })}
                />
              ))}
            </View>
          </ListSection>

          <ListSection title="Notifications" footer="Push notifications are coming soon; this saves your preference.">
            <ToggleRow
              label="Push notifications"
              description="Coming soon"
              value={prefs.data.pushEnabled}
              onChange={(v) => update.mutate({ pushEnabled: v })}
            />
          </ListSection>

          <ListSection
            title="AI helpers"
            footer="AI features aren’t available yet. When they arrive, nothing is ever sent to an AI service unless you allow it here and choose the memory yourself."
          >
            <ToggleRow
              label="Allow optional AI helpers"
              value={prefs.data.aiEnabled}
              onChange={(v) => update.mutate({ aiEnabled: v })}
            />
          </ListSection>

          <Text variant="caption" color="mist">
            Time zone: {prefs.data.timezone}
          </Text>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.xl, paddingTop: spacing.md },
  chips: { flexDirection: 'row', gap: spacing.xs, padding: spacing.md },
});

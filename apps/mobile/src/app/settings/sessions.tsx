import type { SessionInfo } from '@little-moments/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { IS_WEB } from '@/api/config';
import { authApi } from '@/api/auth';
import { errorMessage } from '@/api/errors';
import { queryKeys } from '@/api/queryKeys';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ErrorState } from '@/components/ErrorState';
import { IconButton } from '@/components/IconButton';
import { LoadingState } from '@/components/LoadingState';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Text } from '@/components/Text';
import { useAuthStore } from '@/stores/authStore';
import { toast } from '@/stores/uiStore';
import { colors, radii, spacing } from '@/theme';

function describe(s: SessionInfo): string {
  if (s.deviceName) return s.deviceName;
  if (s.userAgent) return s.userAgent.split(/[/(]/)[0]?.trim() || 'Unknown device';
  return 'Unknown device';
}

function when(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function SessionsScreen() {
  const qc = useQueryClient();
  const refreshToken = useAuthStore((s) => s.refreshToken);
  const sessions = useQuery({ queryKey: queryKeys.sessions, queryFn: authApi.sessions });
  const [revoking, setRevoking] = useState<SessionInfo | null>(null);
  const [confirmOthers, setConfirmOthers] = useState(false);
  const [busy, setBusy] = useState(false);

  const revokeOne = async () => {
    if (!revoking) return;
    setBusy(true);
    try {
      await authApi.revokeSession(revoking.id);
      await qc.invalidateQueries({ queryKey: queryKeys.sessions });
      toast('That device has been signed out.');
      setRevoking(null);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const revokeOthers = async () => {
    if (!refreshToken && !IS_WEB) return;
    setBusy(true);
    try {
      await authApi.revokeOtherSessions(refreshToken);
      await qc.invalidateQueries({ queryKey: queryKeys.sessions });
      toast('All other devices have been signed out.');
      setConfirmOthers(false);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const others = sessions.data?.filter((s) => !s.current) ?? [];

  return (
    <Screen header={<ScreenHeader title="Signed-in devices" />} refreshing={sessions.isRefetching} onRefresh={() => void sessions.refetch()}>
      {sessions.isPending ? (
        <LoadingState variant="list" />
      ) : sessions.isError ? (
        <ErrorState error={sessions.error} onRetry={() => void sessions.refetch()} />
      ) : (
        <View style={styles.content}>
          <View style={styles.card}>
            {sessions.data.map((s) => (
              <View key={s.id} style={styles.row}>
                <View style={styles.flex}>
                  <Text variant="body">{describe(s)}</Text>
                  <Text variant="caption" color="mist">
                    {s.current ? 'This device' : `Last active ${when(s.lastUsedAt)}`} · Signed in {when(s.createdAt)}
                  </Text>
                </View>
                {!s.current ? (
                  <IconButton icon="log-out" label={`Sign out ${describe(s)}`} color="danger" onPress={() => setRevoking(s)} />
                ) : null}
              </View>
            ))}
          </View>
          {others.length > 0 ? (
            <Button label="Sign out of all other devices" variant="secondary" onPress={() => setConfirmOthers(true)} />
          ) : (
            <Text variant="caption" color="mist" align="center">
              You’re only signed in on this device.
            </Text>
          )}
        </View>
      )}

      <ConfirmDialog
        visible={!!revoking}
        title={`Sign out ${revoking ? describe(revoking) : 'this device'}?`}
        message="That device will need to log in again to open the journal."
        confirmLabel="Sign out device"
        destructive
        loading={busy}
        onCancel={() => setRevoking(null)}
        onConfirm={revokeOne}
      />
      <ConfirmDialog
        visible={confirmOthers}
        title="Sign out everywhere else?"
        message={`${others.length} other ${others.length === 1 ? 'device' : 'devices'} will be signed out. This device stays signed in.`}
        confirmLabel="Sign out others"
        destructive
        loading={busy}
        onCancel={() => setConfirmOthers(false)}
        onConfirm={revokeOthers}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg, paddingTop: spacing.md },
  card: { backgroundColor: colors.cream, borderRadius: radii.md, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.md,
    paddingRight: spacing.xs,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.sand,
  },
  flex: { flex: 1, gap: 2 },
});

import { formatAge } from '@little-moments/shared';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { usersApi } from '@/api/users';
import { queryKeys } from '@/api/queryKeys';
import { Avatar } from '@/components/Avatar';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ListRow, ListSection } from '@/components/ListRow';
import { Skeleton } from '@/components/LoadingState';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useActiveChild } from '@/features/children/hooks';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';
import { colors, radii, spacing } from '@/theme';
import { formatBytes } from '@/utils/media';

function StorageCard() {
  const storage = useQuery({ queryKey: queryKeys.storage, queryFn: usersApi.storage });
  if (storage.isPending) {
    return (
      <View style={styles.storage}>
        <Skeleton height={14} width="50%" />
      </View>
    );
  }
  if (storage.isError) {
    return (
      <Pressable accessibilityRole="button" onPress={() => void storage.refetch()} style={styles.storage}>
        <Text variant="callout" color="inkSoft">
          Storage usage didn’t load. Tap to try again.
        </Text>
      </Pressable>
    );
  }
  const s = storage.data;
  return (
    <View style={styles.storage} accessible accessibilityLabel={`${formatBytes(s.usedBytes)} used`}>
      <Text variant="callout">{formatBytes(s.usedBytes)} used</Text>
    </View>
  );
}

export default function ProfileScreen() {
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);
  const { child, children } = useActiveChild();
  const setActiveChildId = useUiStore((s) => s.setActiveChildId);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  return (
    <Screen contentStyle={styles.content}>
      <Text variant="title1" accessibilityRole="header">
        Profile
      </Text>

      {child ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${child.name}, ${formatAge(child.dateOfBirth)}. Edit profile`}
          onPress={() => router.push({ pathname: '/child/[id]/edit', params: { id: child.id } })}
          style={({ pressed }) => [styles.childCard, pressed && styles.pressed]}
        >
          <Avatar name={child.name} uri={child.avatarThumbnailUrl ?? child.avatarUrl} cacheKey={`${child.id}:avatar`} size={64} />
          <View style={styles.flex}>
            <Text variant="title2">{child.name}</Text>
            <Text variant="callout" color="inkSoft">
              {child.nickname ? `“${child.nickname}” · ` : ''}
              {formatAge(child.dateOfBirth)}
            </Text>
          </View>
          <Text variant="caption" color="mossDeep">
            {child.myRole === 'OWNER' ? 'Edit' : ''}
          </Text>
        </Pressable>
      ) : null}

      {children.length > 1 ? (
        <ListSection title="Journals">
          {children.map((c) => (
            <ListRow
              key={c.id}
              label={c.name}
              value={c.id === child?.id ? 'Open' : undefined}
              chevron={c.id !== child?.id}
              onPress={c.id === child?.id ? undefined : () => setActiveChildId(c.id)}
            />
          ))}
        </ListSection>
      ) : null}

      <ListSection title="Account">
        <ListRow icon="user" label="Name" value={user?.name} onPress={() => router.push('/settings/account')} />
        <ListRow icon="key" label="Change password" onPress={() => router.push('/settings/password')} />
      </ListSection>

      <ListSection title="Security">
        <ListRow
          icon="smartphone"
          label="Signed-in devices"
          description="See where you’re signed in and sign out other devices"
          onPress={() => router.push('/settings/sessions')}
        />
      </ListSection>

      <ListSection title="Storage">
        <StorageCard />
      </ListSection>

      <ListSection title="Preferences">
        <ListRow icon="bell" label="Notifications & reminders" onPress={() => router.push('/settings/preferences')} />
      </ListSection>

      <ListSection title="Phone app">
        <ListRow
          icon="download"
          label="Get the app"
          description="Download Little Moments for Android or iPhone"
          onPress={() => router.push('/get-app')}
        />
      </ListSection>

      <ListSection>
        <ListRow icon="log-out" label="Log out" chevron={false} onPress={() => setConfirmLogout(true)} />
        <ListRow icon="trash-2" label="Delete account" tone="danger" onPress={() => router.push('/settings/delete-account')} />
      </ListSection>

      <ConfirmDialog
        visible={confirmLogout}
        title="Log out?"
        message="Your memories stay safely in your journal. You can log back in any time."
        confirmLabel="Log out"
        loading={loggingOut}
        onCancel={() => setConfirmLogout(false)}
        onConfirm={async () => {
          setLoggingOut(true);
          await signOut({ remote: true });
          setLoggingOut(false);
          setConfirmLogout(false);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.xl, paddingTop: spacing.lg },
  childCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    backgroundColor: colors.glassStrong,
  },
  pressed: { backgroundColor: colors.cream },
  flex: { flex: 1, gap: 2 },
  storage: { padding: spacing.md, gap: spacing.xs },
});

import { CHILD_DESCRIPTION_MAX, CHILD_NAME_MAX, type ChildDto } from '@little-moments/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { errorMessage, isApiError } from '@/api/errors';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { DateField } from '@/components/DateField';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { pickFromLibrary } from '@/features/media/pickMedia';
import type { LocalMediaFile } from '@/stores/uploadStore';
import { toast } from '@/stores/uiStore';
import { colors, radii, spacing } from '@/theme';

export interface ChildFormValues {
  name: string;
  nickname: string;
  dateOfBirth: string;
  description: string;
  /** A newly chosen local photo to upload. */
  photo: LocalMediaFile | null;
  removePhoto: boolean;
}

export function ChildProfileForm({
  initial,
  heading,
  intro,
  submitLabel,
  saving,
  onSubmit,
}: {
  initial?: ChildDto;
  heading?: string;
  intro?: string;
  submitLabel: string;
  saving: boolean;
  onSubmit: (values: ChildFormValues) => Promise<void>;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [nickname, setNickname] = useState(initial?.nickname ?? '');
  const [dateOfBirth, setDateOfBirth] = useState<string | null>(initial?.dateOfBirth ?? null);
  const [description, setDescription] = useState(initial?.description ?? '');
  const [photo, setPhoto] = useState<LocalMediaFile | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<'name' | 'dateOfBirth' | 'form', string>>>({});

  const avatarUri = photo?.uri ?? (removePhoto ? null : initial?.avatarThumbnailUrl ?? initial?.avatarUrl ?? null);

  const choosePhoto = async () => {
    try {
      const result = await pickFromLibrary({ kinds: ['images'], multiple: false });
      if (result.permissionDenied) {
        toast('Please allow photo access in Settings to choose a photo.', 'error');
        return;
      }
      if (result.rejected[0]) toast(result.rejected[0], 'error');
      const file = result.files[0];
      if (file) {
        setPhoto(file);
        setRemovePhoto(false);
      }
    } catch {
      toast('We couldn’t open your photos. Please try again.', 'error');
    }
  };

  const submit = async () => {
    const next: typeof errors = {};
    if (!name.trim()) next.name = 'Please add your child’s name.';
    if (!dateOfBirth) next.dateOfBirth = 'Please add a date of birth.';
    setErrors(next);
    if (Object.keys(next).length || !dateOfBirth) return;
    try {
      await onSubmit({ name, nickname, dateOfBirth, description, photo, removePhoto });
    } catch (e) {
      if (isApiError(e) && e.details.length) {
        setErrors({ name: e.fieldMessage('name'), dateOfBirth: e.fieldMessage('dateOfBirth'), form: undefined });
      } else {
        setErrors({ form: errorMessage(e) });
      }
    }
  };

  return (
    <View style={styles.root}>
      {heading ? (
        <View style={styles.head}>
          <Text variant="title1" accessibilityRole="header">
            {heading}
          </Text>
          {intro ? (
            <Text variant="body" color="inkSoft">
              {intro}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.photoRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={avatarUri ? 'Change photo' : 'Add a photo'}
          onPress={choosePhoto}
          style={styles.photoButton}
        >
          {avatarUri || name ? (
            <Avatar name={name || ' '} uri={avatarUri} size={96} cacheKey={photo ? undefined : initial ? `${initial.id}:avatar` : undefined} />
          ) : (
            <View style={styles.photoPlaceholder}>
              <Text variant="caption" color="inkSoft">
                Add photo
              </Text>
            </View>
          )}
        </Pressable>
        <View style={styles.photoActions}>
          <Button label={avatarUri ? 'Change photo' : 'Choose a photo'} variant="secondary" size="md" fullWidth={false} icon="image" onPress={choosePhoto} />
          {avatarUri ? (
            <Button
              label="Remove photo"
              variant="ghost"
              size="md"
              fullWidth={false}
              onPress={() => {
                setPhoto(null);
                setRemovePhoto(!!initial?.avatarUrl);
              }}
            />
          ) : null}
        </View>
      </View>

      <TextField label="Name" value={name} onChangeText={setName} maxLength={CHILD_NAME_MAX} autoCapitalize="words" error={errors.name} />
      <TextField
        label="Nickname (optional)"
        value={nickname}
        onChangeText={setNickname}
        maxLength={CHILD_NAME_MAX}
        placeholder="What do you call them at home?"
      />
      <DateField
        label="Date of birth"
        value={dateOfBirth}
        onChange={setDateOfBirth}
        maximumDate={new Date()}
        relative={false}
        error={errors.dateOfBirth}
      />
      <TextField
        label="A few words about them (optional)"
        value={description}
        onChangeText={setDescription}
        maxLength={CHILD_DESCRIPTION_MAX}
        multiline
        placeholder="Loves bath time, the cat next door and banana pancakes."
      />
      {errors.form ? (
        <Text variant="callout" color="danger" accessibilityLiveRegion="polite">
          {errors.form}
        </Text>
      ) : null}
      <Button label={submitLabel} onPress={submit} loading={saving} testID="child-save" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md, paddingTop: spacing.xs },
  head: { gap: spacing.xs, marginBottom: spacing.xs },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  photoButton: { borderRadius: radii.full },
  photoPlaceholder: {
    width: 96,
    height: 96,
    borderRadius: radii.full,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.sand,
    backgroundColor: colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoActions: { flex: 1, gap: spacing.xxs, alignItems: 'flex-start' },
});

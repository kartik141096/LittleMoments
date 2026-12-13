import {
  MEMORY_MAX_ATTACHMENTS,
  MEMORY_STORY_MAX,
  MEMORY_TITLE_MAX,
  todayIsoDate,
  type MediaAssetDto,
  type MemoryLocation,
} from '@little-moments/shared';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { errorMessage } from '@/api/errors';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DateField } from '@/components/DateField';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { useAttachments } from '@/features/media/useAttachments';
import { spacing } from '@/theme';
import { LocationField } from './LocationField';
import { TagPicker } from './TagPicker';
import { VisibilityField } from './VisibilityField';

export type CaptureMode = 'photo' | 'video' | 'audio' | 'write' | 'camera';

export interface MemoryFormValues {
  title: string;
  story: string;
  occurredAt: string;
  tags: string[];
  location: MemoryLocation | null;
  /** Ordered attachment ids: existing (kept) first, then new uploads. */
  attachmentIds: string[];
}

export interface MemoryFormProps {
  mode: 'create' | 'edit';
  childId: string;
  childName: string;
  /** Unique per form instance; used to group uploads. */
  groupId: string;
  initial?: {
    title?: string | null;
    story?: string | null;
    occurredAt?: string;
    tags?: string[];
    location?: MemoryLocation | null;
    attachments?: MediaAssetDto[];
  };
  initialAction?: CaptureMode;
  onSubmit: (values: MemoryFormValues) => Promise<void>;
  onClose: () => void;
}

export function MemoryForm({ mode, childId, childName, groupId, initial, initialAction, onSubmit, onClose }: MemoryFormProps) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [story, setStory] = useState(initial?.story ?? '');
  const [occurredAt, setOccurredAt] = useState(initial?.occurredAt ?? todayIsoDate());
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  const [location, setLocation] = useState<MemoryLocation | null>(initial?.location ?? null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const storyRef = useRef<ComponentRef<typeof TextInput>>(null);

  const media = useAttachments({
    childId,
    groupId,
    initial: initial?.attachments,
    max: MEMORY_MAX_ATTACHMENTS,
    holderLabel: 'A memory',
    label: 'Photos, videos & sound',
  });
  const { attachmentIds, pending, failed } = media;

  const hasContent = title.trim().length > 0 || story.trim().length > 0 || media.count > 0;
  const canSave = hasContent && pending === 0 && failed === 0 && !saving;
  const dirty =
    mode === 'create'
      ? hasContent || tags.length > 0 || !!location
      : title !== (initial?.title ?? '') ||
        story !== (initial?.story ?? '') ||
        occurredAt !== initial?.occurredAt ||
        media.changed ||
        tags.join('|') !== (initial?.tags ?? []).join('|') ||
        (location?.name ?? null) !== (initial?.location?.name ?? null);

  // Open the preselected capture action once, after the modal has settled.
  const didInitialAction = useRef(false);
  useEffect(() => {
    if (didInitialAction.current || !initialAction) return;
    didInitialAction.current = true;
    const t = setTimeout(() => {
      if (initialAction === 'photo') void media.fromLibrary(['images']);
      else if (initialAction === 'video') void media.fromLibrary(['videos']);
      else if (initialAction === 'audio') media.openRecorder();
      else if (initialAction === 'camera') media.openCamera();
      else if (initialAction === 'write') storyRef.current?.focus();
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAction]);

  const submit = async () => {
    if (!canSave) return;
    setSaving(true);
    setFormError(null);
    try {
      await onSubmit({ title: title.trim(), story: story.trim(), occurredAt, tags, location, attachmentIds });
    } catch (e) {
      setFormError(errorMessage(e, 'We couldn’t save this memory. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const requestClose = () => {
    if (dirty && !saving) setConfirmDiscard(true);
    else onClose();
  };

  const saveHint = !hasContent
    ? 'Add a title, a few words or a photo to save.'
    : pending > 0
      ? `Uploading ${pending} ${pending === 1 ? 'file' : 'files'}…`
      : failed > 0
        ? 'Retry or remove the files that didn’t upload.'
        : null;

  return (
    <Screen
      header={
        <ScreenHeader
          leading="close"
          onLeadingPress={requestClose}
          title={mode === 'create' ? `A moment for ${childName}` : 'Edit memory'}
        />
      }
      footer={
        <View style={styles.footer}>
          {formError ? (
            <Text variant="caption" color="danger" align="center" accessibilityLiveRegion="polite">
              {formError}
            </Text>
          ) : saveHint ? (
            <Text variant="caption" color="mist" align="center">
              {saveHint}
            </Text>
          ) : null}
          <Button
            label={mode === 'create' ? 'Save memory' : 'Save changes'}
            onPress={submit}
            disabled={!canSave}
            loading={saving}
            testID="save-memory"
          />
        </View>
      }
    >
      <View style={styles.form}>
        <TextField
          variant="title"
          placeholder="Give it a title (optional)"
          value={title}
          onChangeText={setTitle}
          maxLength={MEMORY_TITLE_MAX}
          returnKeyType="next"
          onSubmitEditing={() => storyRef.current?.focus()}
          submitBehavior="submit"
          accessibilityLabel="Title"
        />
        <TextField
          ref={storyRef}
          variant="story"
          placeholder={`What happened today? Write it the way you’d tell ${childName} one day…`}
          value={story}
          onChangeText={setStory}
          maxLength={MEMORY_STORY_MAX}
          accessibilityLabel="Story"
          scrollEnabled={false}
        />

        {media.section}

        <View style={styles.section}>
          <Text variant="overline" color="mist">
            Tags
          </Text>
          <TagPicker childId={childId} value={tags} onChange={setTags} />
        </View>

        <View style={styles.section}>
          <Text variant="overline" color="mist">
            Date
          </Text>
          <DateField
            label="When did this happen?"
            value={occurredAt}
            onChange={setOccurredAt}
            maximumDate={new Date()}
          />
        </View>

        <View style={styles.section}>
          <Text variant="overline" color="mist">
            Place
          </Text>
          <LocationField value={location} onChange={setLocation} />
        </View>

        <View style={styles.section}>
          <Text variant="overline" color="mist">
            Visibility
          </Text>
          <VisibilityField />
        </View>
      </View>

      {media.sheets}

      <ConfirmDialog
        visible={confirmDiscard}
        title={mode === 'create' ? 'Leave without saving?' : 'Discard your changes?'}
        message={
          mode === 'create'
            ? 'This little moment hasn’t been saved yet. Anything you’ve added will be removed.'
            : 'Your edits to this memory won’t be kept.'
        }
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        destructive
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() => {
          setConfirmDiscard(false);
          onClose();
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg, paddingTop: spacing.xs },
  section: { gap: spacing.xs },
  footer: { gap: spacing.xs },
});

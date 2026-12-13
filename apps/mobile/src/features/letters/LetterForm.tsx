import {
  LETTER_CONTENT_MAX,
  LETTER_MAX_ATTACHMENTS,
  LETTER_TITLE_MAX,
  SUGGESTED_LETTER_CATEGORIES,
  todayIsoDate,
  type ChildDto,
  type CreateLetterRequest,
  type LetterDto,
  type LetterUnlockInput,
} from '@little-moments/shared';
import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { errorMessage } from '@/api/errors';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DateField } from '@/components/DateField';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { TagChip } from '@/components/TagChip';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { useAttachments } from '@/features/media/useAttachments';
import { spacing } from '@/theme';
import { UnlockField } from './UnlockField';
import { unlockProblem } from './unlock';

export interface LetterFormProps {
  mode: 'create' | 'edit';
  child: ChildDto;
  /** Unique per form instance; used to group uploads. */
  groupId: string;
  initial?: LetterDto;
  onSubmit: (values: Required<Pick<CreateLetterRequest, 'title' | 'content' | 'writtenAt' | 'unlock' | 'attachmentIds'>> & {
    category: string | null;
  }) => Promise<void>;
  onClose: () => void;
}

function unlockFromDto(letter?: LetterDto): LetterUnlockInput {
  const u = letter?.unlock;
  if (u?.type === 'DATE' && u.date) return { type: 'DATE', date: u.date };
  if (u?.type === 'AGE' && u.age != null) return { type: 'AGE', age: u.age };
  return { type: 'NONE' };
}

const sameUnlock = (a: LetterUnlockInput, b: LetterUnlockInput) => JSON.stringify(a) === JSON.stringify(b);

export function LetterForm({ mode, child, groupId, initial, onSubmit, onClose }: LetterFormProps) {
  const initialUnlock = unlockFromDto(initial);
  // A new letter starts with a gentle salutation the parent can keep or change.
  const [title, setTitle] = useState(initial?.title ?? '');
  const [content, setContent] = useState(initial?.content ?? `Dear ${child.name},\n\n`);
  const [category, setCategory] = useState<string | null>(initial?.category ?? null);
  const [writtenAt, setWrittenAt] = useState(initial?.writtenAt ?? todayIsoDate());
  const [unlock, setUnlock] = useState<LetterUnlockInput>(initialUnlock);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const contentRef = useRef<ComponentRef<typeof TextInput>>(null);

  const media = useAttachments({
    childId: child.id,
    groupId,
    initial: initial?.attachments,
    max: LETTER_MAX_ATTACHMENTS,
    holderLabel: 'A letter',
    label: 'Photos & voice notes (optional)',
  });

  const bodyText = content.replace(`Dear ${child.name},`, '').trim();
  const hasContent = title.trim().length > 0 && bodyText.length > 0;
  // An unchanged seal on an existing letter is always allowed to stay as it is.
  const unlockError = mode === 'edit' && sameUnlock(unlock, initialUnlock) ? null : unlockProblem(unlock, child.dateOfBirth);
  const canSave = hasContent && !unlockError && media.pending === 0 && media.failed === 0 && !saving;
  const dirty =
    mode === 'create'
      ? title.trim().length > 0 || bodyText.length > 0 || media.count > 0 || unlock.type !== 'NONE'
      : title !== initial?.title ||
        content !== initial?.content ||
        category !== (initial?.category ?? null) ||
        writtenAt !== initial?.writtenAt ||
        !sameUnlock(unlock, initialUnlock) ||
        media.changed;

  const sealing = unlock.type !== 'NONE';
  const saveLabel = mode === 'create' ? (sealing ? 'Seal letter' : 'Save letter') : 'Save changes';
  const saveHint = !title.trim()
    ? 'Give your letter a title to save it.'
    : !bodyText
      ? `Write a few words to ${child.name}.`
      : unlockError
        ? unlockError
        : media.pending > 0
          ? `Uploading ${media.pending} ${media.pending === 1 ? 'file' : 'files'}…`
          : media.failed > 0
            ? 'Retry or remove the files that didn’t upload.'
            : null;

  const submit = async () => {
    if (!canSave) return;
    setSaving(true);
    setFormError(null);
    try {
      await onSubmit({
        title: title.trim(),
        content: content.trim(),
        category,
        writtenAt,
        unlock,
        attachmentIds: media.attachmentIds,
      });
    } catch (e) {
      setFormError(errorMessage(e, 'We couldn’t save this letter. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const requestClose = () => {
    if (dirty && !saving) setConfirmDiscard(true);
    else onClose();
  };

  return (
    <Screen
      header={
        <ScreenHeader leading="close" onLeadingPress={requestClose} title={mode === 'create' ? `A letter to ${child.name}` : 'Edit letter'} />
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
          <Button label={saveLabel} icon={sealing && mode === 'create' ? 'lock' : undefined} onPress={submit} disabled={!canSave} loading={saving} testID="save-letter" />
        </View>
      }
    >
      <View style={styles.form}>
        <TextField
          variant="title"
          placeholder="Give your letter a title"
          value={title}
          onChangeText={setTitle}
          maxLength={LETTER_TITLE_MAX}
          returnKeyType="next"
          onSubmitEditing={() => contentRef.current?.focus()}
          submitBehavior="submit"
          accessibilityLabel="Letter title"
        />
        <TextField
          ref={contentRef}
          variant="story"
          placeholder={`Dear ${child.name}, …`}
          value={content}
          onChangeText={setContent}
          maxLength={LETTER_CONTENT_MAX}
          accessibilityLabel="Letter"
          scrollEnabled={false}
          autoFocus={mode === 'create'}
        />

        <View style={styles.section}>
          <Text variant="overline" color="mist">
            When should {child.name} open it?
          </Text>
          <UnlockField value={unlock} onChange={setUnlock} childName={child.name} dateOfBirth={child.dateOfBirth} />
        </View>

        <View style={styles.section}>
          <Text variant="overline" color="mist">
            Kind of letter (optional)
          </Text>
          <View style={styles.chips}>
            {SUGGESTED_LETTER_CATEGORIES.map((c) => (
              <TagChip key={c} label={c} selected={category === c} onPress={() => setCategory(category === c ? null : c)} />
            ))}
          </View>
        </View>

        {media.section}

        <View style={styles.section}>
          <Text variant="overline" color="mist">
            Written on
          </Text>
          <DateField label="When did you write this?" value={writtenAt} onChange={setWrittenAt} maximumDate={new Date()} />
        </View>
      </View>

      {media.sheets}

      <ConfirmDialog
        visible={confirmDiscard}
        title={mode === 'create' ? 'Leave without saving?' : 'Discard your changes?'}
        message={mode === 'create' ? 'This letter hasn’t been saved yet. Anything you’ve written will be lost.' : 'Your edits to this letter won’t be kept.'}
        confirmLabel="Discard"
        cancelLabel="Keep writing"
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  footer: { gap: spacing.xs },
});

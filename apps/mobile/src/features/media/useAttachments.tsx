import Feather from '@expo/vector-icons/Feather';
import type { MediaAssetDto } from '@little-moments/shared';
import { useMemo, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { ListRow } from '@/components/ListRow';
import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { UploadProgress } from '@/components/UploadProgress';
import { AttachmentStrip } from '@/features/memories/AttachmentStrip';
import { useGroupUploads } from '@/hooks/useGroupUploads';
import { toast } from '@/stores/uiStore';
import { useUploadStore, type LocalMediaFile, type UploadItem } from '@/stores/uploadStore';
import { colors, minTouch, radii, spacing } from '@/theme';
import { AudioRecorderSheet } from './AudioRecorderSheet';
import { captureWithCamera, pickFromLibrary, type PickResult } from './pickMedia';

export interface UseAttachmentsOptions {
  childId: string;
  /** Unique per form instance; used to group uploads. */
  groupId: string;
  initial?: MediaAssetDto[];
  max: number;
  /** e.g. "A memory" / "A letter" — used in friendly limit messages. */
  holderLabel: string;
  /** Section heading, e.g. "Photos, videos & sound". */
  label: string;
  /** Library picker kinds (letters may want photos and videos too). */
  libraryKinds?: ('images' | 'videos')[];
}

export interface Attachments {
  existing: MediaAssetDto[];
  uploads: UploadItem[];
  /** Ordered ids: existing (kept) first, then finished uploads. */
  attachmentIds: string[];
  count: number;
  pending: number;
  failed: number;
  /** True when kept attachments differ from the initial list. */
  changed: boolean;
  fromLibrary: (kinds?: ('images' | 'videos')[]) => Promise<void>;
  openCamera: () => void;
  openRecorder: () => void;
  /** The attachments section (strip, failed uploads, add buttons). */
  section: ReactNode;
  /** Sheets (recorder, camera) — render once, anywhere inside the screen. */
  sheets: ReactNode;
}

function AddButton({ icon, label, onPress }: { icon: keyof typeof Feather.glyphMap; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.addButton, pressed && styles.addPressed]}
    >
      <Feather name={icon} size={20} color={colors.moss} />
      <Text variant="caption" color="inkSoft">
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Photos, videos and voice notes for a form: picking, camera capture, in-app recording, upload
 * progress, retry and removal. Shared by memories and letters so both behave identically.
 */
export function useAttachments({
  childId,
  groupId,
  initial,
  max,
  holderLabel,
  label,
  libraryKinds = ['images', 'videos'],
}: UseAttachmentsOptions): Attachments {
  const [existing, setExisting] = useState<MediaAssetDto[]>(initial ?? []);
  const [recorderOpen, setRecorderOpenState] = useState(false);
  // Only create the native recorder once it's first needed.
  const [recorderMounted, setRecorderMounted] = useState(false);
  const setRecorderOpen = (open: boolean) => {
    if (open) setRecorderMounted(true);
    setRecorderOpenState(open);
  };
  const [cameraOpen, setCameraOpen] = useState(false);

  const uploads = useGroupUploads(groupId);
  const addUpload = useUploadStore((s) => s.add);
  const removeUpload = useUploadStore((s) => s.remove);
  const retryUpload = useUploadStore((s) => s.retry);

  const count = existing.length + uploads.length;
  const pending = uploads.filter((u) => u.status === 'uploading' || u.status === 'queued').length;
  const failed = uploads.filter((u) => u.status === 'failed').length;
  const remaining = max - count;

  const addFiles = (files: LocalMediaFile[]) => {
    const accepted = files.slice(0, Math.max(0, remaining));
    accepted.forEach((f) => addUpload(groupId, childId, f));
    if (files.length > accepted.length) toast(`${holderLabel} can hold up to ${max} photos, videos or recordings.`);
  };

  const handlePick = (result: PickResult) => {
    if (result.permissionDenied) {
      toast(
        Platform.OS === 'web'
          ? 'Please allow file access in your browser to add photos and videos.'
          : 'Please allow access in Settings to add photos and videos.',
        'error',
      );
      return;
    }
    if (result.rejected.length > 0) toast(result.rejected[0] ?? 'Some files couldn’t be added.', 'error');
    addFiles(result.files);
  };

  const fromLibrary = async (kinds: ('images' | 'videos')[] = libraryKinds) => {
    if (remaining <= 0) {
      toast(`${holderLabel} can hold up to ${max} attachments.`);
      return;
    }
    try {
      handlePick(await pickFromLibrary({ kinds, multiple: true, limit: remaining }));
    } catch {
      toast('We couldn’t open your library. Please try again.', 'error');
    }
  };

  const fromCamera = async (kind: 'images' | 'videos') => {
    setCameraOpen(false);
    try {
      handlePick(await captureWithCamera(kind));
    } catch {
      toast('The camera isn’t available on this device.', 'error');
    }
  };

  const attachmentIds = useMemo(
    () => [...existing.map((a) => a.id), ...uploads.map((u) => u.assetId).filter((id): id is string => !!id)],
    [existing, uploads],
  );

  const initialIds = (initial ?? []).map((a) => a.id).join('|');
  const changed = uploads.length > 0 || existing.map((a) => a.id).join('|') !== initialIds;

  const section = (
    <View style={styles.section}>
      <Text variant="overline" color="mist">
        {label}
      </Text>
      <AttachmentStrip
        existing={existing}
        uploads={uploads}
        onRemoveExisting={(id) => setExisting((list) => list.filter((a) => a.id !== id))}
        onRemoveUpload={(id) => removeUpload(id)}
        onRetryUpload={retryUpload}
      />
      {uploads
        .filter((u) => u.status === 'failed')
        .map((u) => (
          <UploadProgress key={u.localId} item={u} onRetry={() => retryUpload(u.localId)} onRemove={() => removeUpload(u.localId)} />
        ))}
      <View style={styles.addRow}>
        <AddButton icon="image" label="Library" onPress={() => void fromLibrary()} />
        {/* No camera capture on desktop browsers — they pick files instead. */}
        {Platform.OS !== 'web' ? <AddButton icon="camera" label="Camera" onPress={() => setCameraOpen(true)} /> : null}
        <AddButton icon="mic" label="Voice" onPress={() => setRecorderOpen(true)} />
      </View>
    </View>
  );

  const sheets = (
    <>
      {recorderMounted ? (
        <AudioRecorderSheet visible={recorderOpen} onClose={() => setRecorderOpen(false)} onAttach={(file) => addFiles([file])} />
      ) : null}
      <Sheet visible={cameraOpen} onClose={() => setCameraOpen(false)} title="Camera">
        <View style={styles.cameraCard}>
          <ListRow icon="camera" label="Take a photo" onPress={() => void fromCamera('images')} />
          <ListRow icon="video" label="Record a video" onPress={() => void fromCamera('videos')} />
        </View>
      </Sheet>
    </>
  );

  return {
    existing,
    uploads,
    attachmentIds,
    count,
    pending,
    failed,
    changed,
    fromLibrary,
    openCamera: () => {
      if (Platform.OS !== 'web') setCameraOpen(true);
    },
    openRecorder: () => setRecorderOpen(true),
    section,
    sheets,
  };
}

const styles = StyleSheet.create({
  section: { gap: spacing.xs },
  addRow: { flexDirection: 'row', gap: spacing.xs },
  addButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: minTouch + 20,
    borderRadius: radii.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.moss,
    backgroundColor: colors.glass,
  },
  addPressed: { backgroundColor: colors.cream },
  cameraCard: { backgroundColor: colors.glass, borderRadius: radii.md, overflow: 'hidden', marginBottom: spacing.sm },
});

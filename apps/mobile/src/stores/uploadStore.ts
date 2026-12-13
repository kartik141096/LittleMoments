// Per-file upload state for the capture/edit/child-photo flows.
// Each file: request upload → PUT to the pre-signed URL (with progress) → confirm.
import type { MediaAssetDto, MediaKind, UploadInstruction } from '@little-moments/shared';
import { create, type StoreApi, type UseBoundStore } from 'zustand';
import { errorMessage, isApiError } from '@/api/errors';
import { mediaApi, type RequestUploadBody } from '@/api/media';
import { putFile } from '@/features/media/putFile';

export type UploadStatus = 'queued' | 'uploading' | 'uploaded' | 'failed';

export interface LocalMediaFile {
  uri: string;
  kind: MediaKind;
  mimeType: string;
  sizeBytes: number;
  fileName?: string;
  width?: number | null;
  height?: number | null;
  durationMs?: number | null;
}

export interface UploadItem extends LocalMediaFile {
  localId: string;
  /** Groups uploads belonging to one form (e.g. a capture session). */
  groupId: string;
  childId: string;
  purpose?: 'avatar';
  status: UploadStatus;
  /** 0..1 */
  progress: number;
  assetId: string | null;
  asset: MediaAssetDto | null;
  error: string | null;
}

export interface UploadDeps {
  requestUpload: typeof mediaApi.requestUpload;
  completeUpload: typeof mediaApi.completeUpload;
  deleteAsset: (assetId: string) => Promise<unknown>;
  putFile: (
    localUri: string,
    instruction: UploadInstruction,
    opts: { mimeType: string; onProgress: (fraction: number) => void; signal: AbortSignal },
  ) => Promise<void>;
}

export interface UploadState {
  items: Record<string, UploadItem>;
  order: string[];
  add: (groupId: string, childId: string, file: LocalMediaFile, opts?: { purpose?: 'avatar' }) => string;
  retry: (localId: string) => void;
  /** Cancel/forget an upload. Uploaded-but-unsaved assets are deleted on the server (best effort). */
  remove: (localId: string, opts?: { deleteRemote?: boolean }) => void;
  /** Forget a group's items (after save). Does not delete anything remotely. */
  clearGroup: (groupId: string) => void;
  /** Discard a group: cancel in-flight uploads and delete unsaved uploaded assets. */
  discardGroup: (groupId: string) => void;
  reset: () => void;
}

let counter = 0;
const newLocalId = () => `up_${Date.now().toString(36)}_${(counter++).toString(36)}`;

const FRIENDLY: Record<string, string> = {
  UNSUPPORTED_MEDIA_TYPE: 'This file type isn’t supported.',
  FILE_TOO_LARGE: 'This file is too large to upload.',
  UPLOAD_VERIFICATION_FAILED: 'This file doesn’t look like a valid photo, video or recording.',
  UPLOAD_NOT_FOUND_IN_STORAGE: 'The upload didn’t finish. Please try again.',
};

function uploadErrorMessage(e: unknown): string {
  if (isApiError(e)) return FRIENDLY[e.code] ?? e.message;
  return errorMessage(e, 'The upload didn’t finish. Please try again.');
}

export function createUploadStore(deps: UploadDeps): UseBoundStore<StoreApi<UploadState>> {
  const controllers = new Map<string, AbortController>();

  return create<UploadState>((set, get) => {
    const patch = (localId: string, changes: Partial<UploadItem>) =>
      set((s) => {
        const item = s.items[localId];
        if (!item) return s;
        return { items: { ...s.items, [localId]: { ...item, ...changes } } };
      });

    const run = async (localId: string) => {
      const item = get().items[localId];
      if (!item) return;
      const controller = new AbortController();
      controllers.set(localId, controller);
      patch(localId, { status: 'uploading', progress: 0, error: null });
      let lastReported = 0;
      try {
        const body: RequestUploadBody = {
          childId: item.childId,
          kind: item.kind,
          mimeType: item.mimeType,
          sizeBytes: item.sizeBytes,
          fileName: item.fileName,
          ...(item.purpose ? { purpose: item.purpose } : {}),
        };
        const { asset, upload } = await deps.requestUpload(body);
        if (controller.signal.aborted || !get().items[localId]) return;
        patch(localId, { assetId: asset.id });

        await deps.putFile(item.uri, upload, {
          mimeType: item.mimeType,
          signal: controller.signal,
          onProgress: (fraction) => {
            const f = Math.max(0, Math.min(1, fraction));
            // Throttle store updates to whole percentages.
            if (f - lastReported >= 0.01 || f === 1) {
              lastReported = f;
              // Keep a sliver back until the server confirms.
              patch(localId, { progress: Math.min(f, 0.98) });
            }
          },
        });
        if (controller.signal.aborted || !get().items[localId]) return;

        const confirmed = await deps.completeUpload(asset.id);
        if (!get().items[localId]) return;
        patch(localId, { status: 'uploaded', progress: 1, asset: confirmed, assetId: confirmed.id });
      } catch (e) {
        if (controller.signal.aborted || !get().items[localId]) return;
        patch(localId, { status: 'failed', error: uploadErrorMessage(e) });
      } finally {
        controllers.delete(localId);
      }
    };

    const removeLocal = (localId: string) =>
      set((s) => {
        const { [localId]: _removed, ...rest } = s.items;
        return { items: rest, order: s.order.filter((id) => id !== localId) };
      });

    return {
      items: {},
      order: [],

      add: (groupId, childId, file, opts) => {
        const localId = newLocalId();
        const item: UploadItem = {
          ...file,
          localId,
          groupId,
          childId,
          purpose: opts?.purpose,
          status: 'queued',
          progress: 0,
          assetId: null,
          asset: null,
          error: null,
        };
        set((s) => ({ items: { ...s.items, [localId]: item }, order: [...s.order, localId] }));
        void run(localId);
        return localId;
      },

      retry: (localId) => {
        const item = get().items[localId];
        if (!item || item.status === 'uploading' || item.status === 'uploaded') return;
        // A fresh upload slot is requested; the server cleans up the abandoned pending asset.
        patch(localId, { assetId: null, asset: null });
        void run(localId);
      },

      remove: (localId, opts) => {
        const item = get().items[localId];
        if (!item) return;
        controllers.get(localId)?.abort();
        controllers.delete(localId);
        removeLocal(localId);
        if ((opts?.deleteRemote ?? true) && item.status === 'uploaded' && item.assetId) {
          deps.deleteAsset(item.assetId).catch(() => undefined);
        }
      },

      clearGroup: (groupId) => {
        const ids = get().order.filter((id) => get().items[id]?.groupId === groupId);
        ids.forEach((id) => {
          controllers.get(id)?.abort();
          controllers.delete(id);
          removeLocal(id);
        });
      },

      discardGroup: (groupId) => {
        const ids = get().order.filter((id) => get().items[id]?.groupId === groupId);
        ids.forEach((id) => get().remove(id, { deleteRemote: true }));
      },

      reset: () => {
        controllers.forEach((c) => c.abort());
        controllers.clear();
        set({ items: {}, order: [] });
      },
    };
  });
}

export const useUploadStore = createUploadStore({
  requestUpload: (body) => mediaApi.requestUpload(body),
  completeUpload: (assetId) => mediaApi.completeUpload(assetId),
  deleteAsset: (assetId) => mediaApi.remove(assetId),
  putFile,
});

// ── Selectors ─────────────────────────────────────────────────

export function selectGroupItems(state: UploadState, groupId: string): UploadItem[] {
  return state.order.map((id) => state.items[id]).filter((i): i is UploadItem => !!i && i.groupId === groupId);
}

export function selectGroupBusy(state: UploadState, groupId: string): boolean {
  return state.order.some((id) => {
    const i = state.items[id];
    return !!i && i.groupId === groupId && i.status !== 'uploaded';
  });
}

/**
 * Upload a single file and wait for confirmation (used for child photos, where the next step
 * needs the asset id). Throws on failure.
 */
export async function uploadFileNow(
  childId: string,
  file: LocalMediaFile,
  opts: { purpose?: 'avatar'; onProgress?: (fraction: number) => void } = {},
): Promise<MediaAssetDto> {
  const { asset, upload } = await mediaApi.requestUpload({
    childId,
    kind: file.kind,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    fileName: file.fileName,
    ...(opts.purpose ? { purpose: opts.purpose } : {}),
  });
  await putFile(file.uri, upload, {
    mimeType: file.mimeType,
    onProgress: opts.onProgress ?? (() => undefined),
    signal: new AbortController().signal,
  });
  return mediaApi.completeUpload(asset.id);
}

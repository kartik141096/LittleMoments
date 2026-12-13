import type {
  GalleryItemDto,
  MediaAssetDto,
  MediaKind,
  Paginated,
  RequestUploadRequest,
  RequestUploadResponse,
  SignedUrlResponse,
} from '@little-moments/shared';
import { api } from './client';

const id = (v: string) => encodeURIComponent(v);

/** Avatar uploads pass `purpose: "avatar"` (docs/API.md → Child profiles). */
export type RequestUploadBody = RequestUploadRequest & { purpose?: 'avatar' };

export const mediaApi = {
  requestUpload: (body: RequestUploadBody) => api.post<RequestUploadResponse>('/media/uploads', body),
  completeUpload: (assetId: string) => api.post<MediaAssetDto>(`/media/uploads/${id(assetId)}/complete`),
  get: (assetId: string) => api.get<MediaAssetDto>(`/media/${id(assetId)}`),
  downloadUrl: (assetId: string) => api.get<SignedUrlResponse>(`/media/${id(assetId)}/download`),
  remove: (assetId: string) => api.delete(`/media/${id(assetId)}`),
  gallery: (childId: string, params: { kind?: MediaKind; cursor?: string; limit?: number }) =>
    api.get<Paginated<GalleryItemDto>>(`/children/${id(childId)}/media`, { query: params }),
};

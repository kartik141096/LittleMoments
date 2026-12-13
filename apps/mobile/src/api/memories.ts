import type {
  CreateMemoryRequest,
  MemoryDto,
  MemoryListQuery,
  MemorySummaryDto,
  MonthCountDto,
  Paginated,
  TagsResponse,
  UpdateMemoryRequest,
} from '@little-moments/shared';
import { api } from './client';

const id = (v: string) => encodeURIComponent(v);

export const memoriesApi = {
  list: (childId: string, query: MemoryListQuery) =>
    api.get<Paginated<MemorySummaryDto>>(`/children/${id(childId)}/memories`, { query: { ...query } }),
  months: (childId: string) => api.get<MonthCountDto[]>(`/children/${id(childId)}/memories/months`),
  create: (childId: string, body: CreateMemoryRequest) =>
    api.post<MemoryDto>(`/children/${id(childId)}/memories`, body),
  get: (memoryId: string) => api.get<MemoryDto>(`/memories/${id(memoryId)}`),
  update: (memoryId: string, body: UpdateMemoryRequest) => api.patch<MemoryDto>(`/memories/${id(memoryId)}`, body),
  remove: (memoryId: string) => api.delete(`/memories/${id(memoryId)}`),
  tags: (childId: string) => api.get<TagsResponse>(`/children/${id(childId)}/tags`),
};

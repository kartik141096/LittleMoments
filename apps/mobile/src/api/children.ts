import type { ChildDto, CreateChildRequest, HomeSummaryDto, UpdateChildRequest } from '@little-moments/shared';
import { api } from './client';

const id = (v: string) => encodeURIComponent(v);

export const childrenApi = {
  list: () => api.get<ChildDto[]>('/children'),
  get: (childId: string) => api.get<ChildDto>(`/children/${id(childId)}`),
  create: (body: CreateChildRequest) => api.post<ChildDto>('/children', body),
  update: (childId: string, body: UpdateChildRequest) => api.patch<ChildDto>(`/children/${id(childId)}`, body),
  home: (childId: string) => api.get<HomeSummaryDto>(`/children/${id(childId)}/home`),
};

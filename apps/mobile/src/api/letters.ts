import type { CreateLetterRequest, LetterDto, LetterSummaryDto, UpdateLetterRequest } from '@little-moments/shared';
import { api } from './client';

const id = (v: string) => encodeURIComponent(v);

export const lettersApi = {
  list: (childId: string) => api.get<LetterSummaryDto[]>(`/children/${id(childId)}/letters`),
  create: (childId: string, body: CreateLetterRequest) => api.post<LetterDto>(`/children/${id(childId)}/letters`, body),
  get: (letterId: string) => api.get<LetterDto>(`/letters/${id(letterId)}`),
  update: (letterId: string, body: UpdateLetterRequest) => api.patch<LetterDto>(`/letters/${id(letterId)}`, body),
  remove: (letterId: string) => api.delete(`/letters/${id(letterId)}`),
};

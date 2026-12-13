import type {
  ChangePasswordRequest,
  StorageUsageDto,
  UpdateMeRequest,
  UserDto,
  UserPreferencesDto,
} from '@little-moments/shared';
import { api, apiRequest } from './client';

export const usersApi = {
  me: () => api.get<UserDto>('/users/me'),
  updateMe: (body: UpdateMeRequest) => api.patch<UserDto>('/users/me', body),
  changePassword: (body: ChangePasswordRequest) => api.post<void>('/users/me/password', body),
  preferences: () => api.get<UserPreferencesDto>('/users/me/preferences'),
  updatePreferences: (body: Partial<UserPreferencesDto>) =>
    api.patch<UserPreferencesDto>('/users/me/preferences', body),
  storage: () => api.get<StorageUsageDto>('/users/me/storage'),
  deleteAccount: (password: string) => apiRequest<void>('/users/me', { method: 'DELETE', body: { password } }),
};

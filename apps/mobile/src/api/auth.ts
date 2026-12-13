import type {
  AuthResponse,
  LoginRequest,
  RegisterRequest,
  SessionInfo,
} from '@little-moments/shared';
import { api } from './client';

export const authApi = {
  register: (body: RegisterRequest) => api.post<AuthResponse>('/auth/register', body, { auth: false }),
  login: (body: LoginRequest) => api.post<AuthResponse>('/auth/login', body, { auth: false }),
  logout: (refreshToken: string | null) => api.post<void>('/auth/logout', refreshToken ? { refreshToken } : {}),
  sessions: () => api.get<SessionInfo[]>('/auth/sessions'),
  revokeSession: (id: string) => api.delete(`/auth/sessions/${encodeURIComponent(id)}`),
  revokeOtherSessions: (refreshToken: string | null) =>
    api.post<void>('/auth/sessions/revoke-others', refreshToken ? { refreshToken } : {}),
};

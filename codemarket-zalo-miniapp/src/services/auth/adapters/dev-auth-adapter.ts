import { apiClient } from '@/services/api';
import { ApiError } from '@/services/api/errors';
import type { AuthAdapter } from './auth-adapter';
import type { AuthSessionResponse, MiniAppUser } from '../types';

export class DevAuthAdapter implements AuthAdapter {
  login(): Promise<AuthSessionResponse> {
    return apiClient.post<AuthSessionResponse>('/auth/dev-login');
  }

  linkAccount(): Promise<AuthSessionResponse> {
    return Promise.reject(new ApiError('LiÃªn káº¿t Zalo chá»‰ khả»‰ dá»¥ng trong Zalo Mini App.', { kind: 'unexpected', code: 'DEV_AUTH_UNSUPPORTED' }));
  }

  refresh(refreshToken: string): Promise<AuthSessionResponse> {
    return apiClient.post<AuthSessionResponse>('/auth/zalo/refresh', { refreshToken });
  }

  logout(refreshToken: string): Promise<{ message: string }> {
    return apiClient.post<{ message: string }>('/auth/zalo/logout', { refreshToken });
  }

  getCurrentUser(): Promise<MiniAppUser> {
    return apiClient.get<MiniAppUser>('/auth/me');
  }
}

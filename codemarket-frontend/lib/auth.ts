import type {
  AuthResponse,
  LoginPayload,
  RegisterPayload,
  ResetPasswordPayload,
} from '@/types/auth';
import type { User } from '@/types/user';
import { apiRequest } from './api';
import { PUBLIC_API_BASE_URL } from './constants';

export async function login(payload: LoginPayload) {
  return apiRequest<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function register(payload: RegisterPayload) {
  return apiRequest<{ message: string; user?: User }>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function forgotPassword(email: string) {
  return apiRequest<{ message: string }>('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function resetPassword(payload: ResetPasswordPayload) {
  return apiRequest<{ message: string }>('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function verifyEmail(token: string) {
  return apiRequest<{ message: string }>('/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
}

export async function resendVerificationEmail(email: string) {
  return apiRequest<{ message: string }>('/auth/resend-verification-email', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function googleLoginUrl() {
  return `${PUBLIC_API_BASE_URL}/auth/google`;
}

export async function getCurrentUser() {
  return apiRequest<User>('/auth/me');
}

export async function logout() {
  return apiRequest<{ message: string }>('/auth/logout', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

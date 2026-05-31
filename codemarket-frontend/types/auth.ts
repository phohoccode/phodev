import type { User } from './user';

export interface AuthResponse {
  accessToken?: string;
  refreshToken?: string;
  user: User;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload extends LoginPayload {
  username?: string;
  fullName?: string;
}

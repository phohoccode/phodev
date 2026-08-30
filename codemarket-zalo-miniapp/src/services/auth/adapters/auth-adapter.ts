import type { AuthSessionResponse, MiniAppUser } from '../types';

export interface AuthAdapter {
  login(): Promise<AuthSessionResponse>;
  linkAccount(email: string, password: string): Promise<AuthSessionResponse>;
  refresh(refreshToken: string): Promise<AuthSessionResponse>;
  logout(refreshToken: string): Promise<{ message: string }>;
  getCurrentUser(): Promise<MiniAppUser>;
}

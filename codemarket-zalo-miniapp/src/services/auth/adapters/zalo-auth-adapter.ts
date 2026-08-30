import { ApiError } from '@/services/api/errors';
import { getCurrentUser, getZaloAccessToken, linkZaloAccount, loginWithZaloToken, logoutCodeMarketSession, refreshCodeMarketSession } from '../auth-client';
import type { AuthAdapter } from './auth-adapter';
import type { AuthSessionResponse, MiniAppUser } from '../types';

export class ZaloAuthAdapter implements AuthAdapter {
  private pendingAccessToken: string | undefined;

  async login(): Promise<AuthSessionResponse> {
    const accessToken = await getZaloAccessToken();
    try {
      const session = await loginWithZaloToken(accessToken);
      this.pendingAccessToken = undefined;
      return session;
    } catch (error) {
      if (error instanceof ApiError && error.code === 'ACCOUNT_LINK_REQUIRED') {
        this.pendingAccessToken = accessToken;
      }
      throw error;
    }
  }

  async linkAccount(email: string, password: string): Promise<AuthSessionResponse> {
    if (!this.pendingAccessToken) {
      throw new ApiError('PhiÃªn xÃ¡c thá»±c Zalo Ä‘Ã£ háº¿t. Vui lÃ²ng thá»­ láº¡i.', { kind: 'unexpected', code: 'ZALO_AUTH_FAILED' });
    }
    const session = await linkZaloAccount(this.pendingAccessToken, email, password);
    this.pendingAccessToken = undefined;
    return session;
  }

  refresh(refreshToken: string): Promise<AuthSessionResponse> {
    return refreshCodeMarketSession(refreshToken);
  }

  logout(refreshToken: string): Promise<{ message: string }> {
    return logoutCodeMarketSession(refreshToken);
  }

  getCurrentUser(): Promise<MiniAppUser> {
    return getCurrentUser();
  }
}

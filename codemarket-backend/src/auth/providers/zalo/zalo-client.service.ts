import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { VerifiedZaloIdentity, ZaloProfileResponse } from './zalo.types';

const ZALO_PROFILE_URL = 'https://graph.zalo.me/v2.0/me';
const ZALO_TIMEOUT_MS = 8_000;

@Injectable()
export class ZaloClientService {
  async verifyAccessToken(accessToken: string): Promise<VerifiedZaloIdentity> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), ZALO_TIMEOUT_MS);

    try {
      const response = await fetch(ZALO_PROFILE_URL, {
        headers: { access_token: accessToken },
        signal: controller.signal,
      });

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        payload = undefined;
      }

      if (!response.ok) {
        throw new UnauthorizedException('Xác thực Zalo không thành công.');
      }

      if (!payload || typeof payload !== 'object') {
        throw new UnauthorizedException('Xác thực Zalo không thành công.');
      }

      const profile = payload as ZaloProfileResponse;
      if (typeof profile.id !== 'string' || profile.id.length === 0) {
        throw new UnauthorizedException('Xác thực Zalo không thành công.');
      }

      return {
        providerUserId: profile.id,
        name: typeof profile.name === 'string' ? profile.name : undefined,
        avatarUrl:
          profile.picture && typeof profile.picture === 'object' &&
          profile.picture.data && typeof profile.picture.data.url === 'string'
            ? profile.picture.data.url
            : undefined,
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new ServiceUnavailableException('Zalo authentication service unavailable');
      }
      throw new ServiceUnavailableException('Zalo authentication service unavailable');
    } finally {
      clearTimeout(timeout);
    }
  }
}

import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { AuthProvider } from '@prisma/client';
import { ZaloAuthService, ACCOUNT_LINK_REQUIRED_CODE, IDENTITY_CONFLICT_CODE } from '../../src/auth/providers/zalo/zalo-auth.service';
import { ZaloClientService } from '../../src/auth/providers/zalo/zalo-client.service';
import * as bcrypt from 'bcrypt';

describe('Zalo authentication boundaries', () => {
  const verifiedIdentity = { providerUserId: 'zalo-user-1' };
  const tokenPair = { accessToken: 'cm-access', refreshToken: 'cm-refresh', user: { id: 'user-1' } };

  function service() {
    const prisma = {
      userIdentity: { findUnique: jest.fn() },
      $transaction: jest.fn(),
    } as any;
    const usersService = { findByEmailWithPassword: jest.fn() } as any;
    const authService = { issueTokensForUserId: jest.fn().mockResolvedValue(tokenPair) } as any;
    const zaloClient = { verifyAccessToken: jest.fn().mockResolvedValue(verifiedIdentity) } as any;
    return { subject: new ZaloAuthService(zaloClient, prisma, usersService, authService), prisma, usersService, authService, zaloClient };
  }

  it('logs in only an existing linked identity', async () => {
    const ctx = service();
    ctx.prisma.userIdentity.findUnique.mockResolvedValue({ userId: 'user-1', user: { deletedAt: null } });

    await expect(ctx.subject.login('zalo-token')).resolves.toEqual(tokenPair);
    expect(ctx.authService.issueTokensForUserId).toHaveBeenCalledWith('user-1');
  });

  it('requires explicit account linking for an unlinked identity', async () => {
    const ctx = service();
    ctx.prisma.userIdentity.findUnique.mockResolvedValue(null);

    await expect(ctx.subject.login('zalo-token')).rejects.toMatchObject({
      response: { code: ACCOUNT_LINK_REQUIRED_CODE },
    });
    expect(ctx.authService.issueTokensForUserId).not.toHaveBeenCalled();
  });

  it('requires the existing CodeMarket password and rejects a conflicting identity', async () => {
    const ctx = service();
    ctx.usersService.findByEmailWithPassword.mockResolvedValue({
      id: 'user-1', status: 'active', emailVerified: true, passwordHash: 'hash',
    });
    jest.spyOn(bcrypt, 'compare').mockResolvedValue(true as never);
    const tx = {
      userIdentity: {
        findUnique: jest.fn().mockResolvedValue({ userId: 'other-user' }),
        create: jest.fn(),
      },
    };
    ctx.prisma.$transaction.mockImplementation((callback: (client: typeof tx) => unknown) => callback(tx));

    await expect(ctx.subject.link({ accessToken: 'zalo-token', email: 'user@example.com', password: 'password' })).rejects.toMatchObject({
      response: { code: IDENTITY_CONFLICT_CODE },
    });
    expect(tx.userIdentity.create).not.toHaveBeenCalled();
  });

  it('rejects blocked or unverified accounts before linking', async () => {
    const ctx = service();
    ctx.usersService.findByEmailWithPassword.mockResolvedValue({
      id: 'user-1', status: 'blocked', emailVerified: false, passwordHash: 'hash',
    });

    await expect(ctx.subject.link({ accessToken: 'zalo-token', email: 'user@example.com', password: 'password' })).rejects.toBeInstanceOf(UnauthorizedException);
    expect(ctx.prisma.$transaction).not.toHaveBeenCalled();
  });

  it('verifies the provider token through the trusted Zalo endpoint', async () => {
    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'zalo-user-1', name: 'Zalo User' }),
    }) as typeof fetch;
    try {
      await expect(new ZaloClientService().verifyAccessToken('provider-token')).resolves.toMatchObject({ providerUserId: 'zalo-user-1' });
      expect(global.fetch).toHaveBeenCalledWith('https://graph.zalo.me/v2.0/me', expect.objectContaining({ headers: { access_token: 'provider-token' } }));
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('does not turn provider rejection into a successful login', async () => {
    const ctx = service();
    ctx.zaloClient.verifyAccessToken.mockRejectedValue(new UnauthorizedException('Zalo authentication failed'));
    await expect(ctx.subject.login('bad-token')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(ctx.prisma.userIdentity.findUnique).not.toHaveBeenCalled();
  });

  it('uses the ZALO provider discriminator for identity lookups', async () => {
    const ctx = service();
    ctx.prisma.userIdentity.findUnique.mockResolvedValue({ userId: 'user-1', user: { deletedAt: null } });
    await ctx.subject.login('zalo-token');
    expect(ctx.prisma.userIdentity.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { provider_providerUserId: { provider: AuthProvider.ZALO, providerUserId: 'zalo-user-1' } },
    }));
  });

  it('does not swallow provider service failures as identity matches', async () => {
    const ctx = service();
    ctx.zaloClient.verifyAccessToken.mockRejectedValue(new Error('timeout'));
    await expect(ctx.subject.login('provider-token')).rejects.toBeInstanceOf(Error);
  });
});

import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthProvider, Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { AuthService } from '../../auth.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { UsersService } from '../../../users/users.service';
import { ZaloMiniAppLinkDto } from '../../dto/zalo-miniapp-link.dto';
import { ZaloClientService } from './zalo-client.service';

export const ACCOUNT_LINK_REQUIRED_CODE = 'ACCOUNT_LINK_REQUIRED';
export const IDENTITY_CONFLICT_CODE = 'IDENTITY_CONFLICT';

@Injectable()
export class ZaloAuthService {
  constructor(
    private readonly zaloClient: ZaloClientService,
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    private readonly authService: AuthService,
  ) {}

  async login(accessToken: string) {
    const identity = await this.zaloClient.verifyAccessToken(accessToken);
    const linked = await this.prisma.userIdentity.findUnique({
      where: {
        provider_providerUserId: {
          provider: AuthProvider.ZALO,
          providerUserId: identity.providerUserId,
        },
      },
      select: { userId: true, user: { select: { deletedAt: true } } },
    });

    if (!linked || linked.user.deletedAt) {
      throw new ConflictException({
        code: ACCOUNT_LINK_REQUIRED_CODE,
        message: 'Hãy liên kết Zalo với tài khoản CodeMarket hiện có để tiếp tục.',
      });
    }

    return this.authService.issueTokensForUserId(linked.userId);
  }

  async link(dto: ZaloMiniAppLinkDto) {
    const identity = await this.zaloClient.verifyAccessToken(dto.accessToken);
    const user = await this.usersService.findByEmailWithPassword(dto.email);

    if (!user || !user.passwordHash || !user.emailVerified) {
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }
    if (user.status === 'blocked') {
      throw new UnauthorizedException('Tài khoản của bạn đã bị khóa.');
    }

    const passwordMatched = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatched) throw new UnauthorizedException('Email hoặc mật khẩu không đúng');

    try {
      await this.prisma.$transaction(async (tx) => {
        const existing = await tx.userIdentity.findUnique({
          where: {
            provider_providerUserId: {
              provider: AuthProvider.ZALO,
              providerUserId: identity.providerUserId,
            },
          },
          select: { userId: true },
        });
        if (existing && existing.userId !== user.id) {
          throw new ConflictException({
            code: IDENTITY_CONFLICT_CODE,
            message: 'Tài khoản Zalo đã được liên kết với tài khoản khác.',
          });
        }
        if (!existing) {
          await tx.userIdentity.create({
            data: {
              userId: user.id,
              provider: AuthProvider.ZALO,
              providerUserId: identity.providerUserId,
            },
          });
        }
      });
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException({ code: IDENTITY_CONFLICT_CODE, message: 'Tài khoản Zalo vừa được liên kết. Vui lòng thử lại.' });
      }
      throw error;
    }

    return this.authService.issueTokensForUserId(user.id);
  }
}

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { UserStatus } from '@prisma/client';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { ACCOUNT_BLOCKED_MESSAGE } from '../auth.service';
import {
  AuthenticatedUser,
  JwtPayload,
} from '../interfaces/jwt-payload.interface';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        (request) => {
          const parsedCookie = request?.cookies?.access_token as string | undefined;
          if (parsedCookie) return parsedCookie;

          const cookieHeader = request?.headers?.cookie as string | undefined;
          if (!cookieHeader) return null;
          const cookies = Object.fromEntries(cookieHeader.split(';').map((cookie) => {
            const [key, ...value] = cookie.trim().split('=');
            return [key, decodeURIComponent(value.join('='))];
          }));
          return cookies.access_token ?? null;
        },
      ]),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_ACCESS_SECRET') ?? 'change-me-access',
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    const user = await this.prisma.user.findFirst({
      where: { id: payload.sub, deletedAt: null },
      select: {
        id: true,
        email: true,
        status: true,
        role: { select: { name: true } },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ.');
    }

    if (user.status === UserStatus.blocked) {
      throw new UnauthorizedException(ACCOUNT_BLOCKED_MESSAGE);
    }

    return {
      id: user.id,
      email: user.email,
      role: user.role.name,
    };
  }
}

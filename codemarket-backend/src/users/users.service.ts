import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { RoleName } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RolesService } from '../roles/roles.service';
import { UpdateProfileDto } from './dto/update-profile.dto';

const userSelect = {
  id: true,
  email: true,
  username: true,
  fullName: true,
  avatarUrl: true,
  phone: true,
  provider: true,
  googleId: true,
  emailVerified: true,
  emailVerifiedAt: true,
  status: true,
  role: {
    select: {
      id: true,
      name: true,
    },
  },
  sellerProfile: {
    select: {
      id: true,
    },
  },
  createdAt: true,
  updatedAt: true,
};

function toUserResponse<T extends { sellerProfile?: { id: string } | null }>(
  user: T,
) {
  const { sellerProfile, ...safeUser } = user;
  return {
    ...safeUser,
    hasSellerProfile: Boolean(sellerProfile),
    sellerProfileId: sellerProfile?.id ?? null,
  };
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rolesService: RolesService,
  ) {}

  async createUser(data: {
    email: string;
    passwordHash?: string | null;
    username?: string;
    fullName?: string;
    avatarUrl?: string | null;
    provider?: string;
    googleId?: string | null;
    emailVerified?: boolean;
    emailVerifiedAt?: Date | null;
    roleName?: RoleName;
  }) {
    const duplicatedUser = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: data.email },
          ...(data.username ? [{ username: data.username }] : []),
        ],
      },
    });

    if (duplicatedUser) {
      throw new ConflictException('Email hoặc tên người dùng đã được sử dụng.');
    }

    const role = await this.rolesService.findByName(data.roleName ?? RoleName.user);

    const user = await this.prisma.user.create({
      data: {
        email: data.email,
        passwordHash: data.passwordHash,
        username: data.username,
        fullName: data.fullName,
        avatarUrl: data.avatarUrl,
        provider: data.provider ?? 'credentials',
        googleId: data.googleId,
        emailVerified: data.emailVerified ?? false,
        emailVerifiedAt: data.emailVerifiedAt,
        roleId: role.id,
      },
      select: userSelect,
    });

    return toUserResponse(user);
  }

  async findById(id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: userSelect,
    });

    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng.');
    }

    return toUserResponse(user);
  }

  async findByEmailWithPassword(email: string) {
    return this.prisma.user.findFirst({
      where: { email, deletedAt: null },
      include: {
        role: {
          select: {
            id: true,
            name: true,
          },
        },
        sellerProfile: {
          select: {
            id: true,
          },
        },
      },
    });
  }

  async findByIdWithPassword(id: string) {
    return this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      include: {
        role: {
          select: {
            id: true,
            name: true,
          },
        },
        sellerProfile: {
          select: {
            id: true,
          },
        },
      },
    });
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    if (dto.username) {
      const duplicatedUser = await this.prisma.user.findFirst({
        where: {
          username: dto.username,
          id: { not: userId },
        },
      });

      if (duplicatedUser) {
        throw new ConflictException('Tên người dùng đã được sử dụng.');
      }
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: dto,
      select: userSelect,
    });

    return toUserResponse(user);
  }

  async updatePassword(userId: string, passwordHash: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });
  }
}

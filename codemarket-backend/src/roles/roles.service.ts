import { Injectable, OnModuleInit } from '@nestjs/common';
import { RoleName } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const DEFAULT_ROLES: Array<{ name: RoleName; description: string }> = [
  { name: RoleName.user, description: 'Vai trò người mua' },
  { name: RoleName.seller, description: 'Vai trò người bán' },
  { name: RoleName.admin, description: 'Vai trò quản trị viên' },
];

@Injectable()
export class RolesService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    await this.ensureDefaultRoles();
  }

  async ensureDefaultRoles(): Promise<void> {
    await Promise.all(
      DEFAULT_ROLES.map((role) =>
        this.prisma.role.upsert({
          where: { name: role.name },
          update: { description: role.description },
          create: role,
        }),
      ),
    );
  }

  async findAll() {
    await this.ensureDefaultRoles();

    return this.prisma.role.findMany({
      orderBy: { name: 'asc' },
    });
  }

  async findByName(name: RoleName) {
    await this.ensureDefaultRoles();

    return this.prisma.role.findUniqueOrThrow({
      where: { name },
    });
  }
}

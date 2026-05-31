import { Injectable, OnModuleInit } from '@nestjs/common';
import { RoleName } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const DEFAULT_ROLES: Array<{ name: RoleName; description: string }> = [
  { name: RoleName.user, description: 'Default buyer role' },
  { name: RoleName.seller, description: 'Seller role' },
  { name: RoleName.admin, description: 'Administrator role' },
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

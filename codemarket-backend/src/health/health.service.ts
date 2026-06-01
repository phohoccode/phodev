import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';

type HealthStatus = 'ok' | 'unhealthy';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  live() {
    return this.base('ok');
  }

  async health() {
    const database = await this.checkDatabase();
    const status: HealthStatus = database.status === 'ok' ? 'ok' : 'unhealthy';

    return {
      ...this.base(status),
      checks: {
        database,
        payosConfig: this.payosConfig(),
      },
    };
  }

  async ready() {
    const result = await this.health();
    if (result.status !== 'ok') {
      throw new ServiceUnavailableException(result);
    }
    return result;
  }

  private base(status: HealthStatus) {
    return {
      status,
      timestamp: new Date().toISOString(),
      uptime: Math.round(process.uptime()),
      environment: this.config.get<string>('NODE_ENV') ?? 'development',
      version: process.env.npm_package_version ?? '0.0.0',
    };
  }

  private async checkDatabase() {
    const startedAt = Date.now();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return {
        status: 'ok' as const,
        responseTimeMs: Date.now() - startedAt,
      };
    } catch {
      return {
        status: 'unhealthy' as const,
        responseTimeMs: Date.now() - startedAt,
      };
    }
  }

  private payosConfig() {
    const configured = Boolean(
      this.config.get<string>('PAYOS_CLIENT_ID') &&
        this.config.get<string>('PAYOS_API_KEY') &&
        this.config.get<string>('PAYOS_CHECKSUM_KEY'),
    );

    return {
      status: configured ? 'configured' : 'missing',
    };
  }
}

import {
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { DatabaseObservabilityService } from '../common/database/database-observability.service';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(
    @Optional()
    private readonly databaseObservability?: DatabaseObservabilityService,
  ) {
    super({
      log:
        process.env.NODE_ENV === 'development'
          ? ['query', 'info', 'warn', 'error']
          : ['warn', 'error'],
    });

    if (this.databaseObservability?.isEnabled()) {
      const executeTransaction = this.$transaction.bind(this) as (
        input: unknown,
        options?: { maxWait?: number; timeout?: number },
      ) => Promise<unknown>;
      Object.defineProperty(this, '$transaction', {
        configurable: true,
        value: (
          input: unknown,
          options?: { maxWait?: number; timeout?: number },
        ) =>
          this.databaseObservability!.measureTransaction(
            'prisma_transaction',
            () => executeTransaction(input, options),
            options?.timeout,
            options?.maxWait,
          ),
      });
    }
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}

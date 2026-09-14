import { Global, Module } from '@nestjs/common';
import { DatabaseObservabilityService } from '../common/database/database-observability.service';
import { PrismaService } from './prisma.service';

@Global()
@Module({
  providers: [DatabaseObservabilityService, PrismaService],
  exports: [DatabaseObservabilityService, PrismaService],
})
export class PrismaModule {}

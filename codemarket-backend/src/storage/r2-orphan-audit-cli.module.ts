import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { R2OrphanAuditService } from './r2-orphan-audit.service';
import { StorageModule } from './storage.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),
    PrismaModule,
    StorageModule,
  ],
  providers: [R2OrphanAuditService],
})
export class R2OrphanAuditCliModule {}

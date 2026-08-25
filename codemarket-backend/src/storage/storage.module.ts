import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { R2StorageDriver } from './drivers/r2-storage.driver';
import { StorageService } from './storage.service';
import { StorageCleanupService } from './storage-cleanup.service';
import { PrismaModule } from '../prisma/prisma.module';
import { R2CleanupQueueService } from './r2-cleanup-queue.service';
import { R2ObjectReferenceService } from './r2-object-reference.service';

@Module({
  imports: [ConfigModule, PrismaModule],
  providers: [
    R2StorageDriver,
    StorageService,
    R2ObjectReferenceService,
    R2CleanupQueueService,
    StorageCleanupService,
  ],
  exports: [
    StorageService,
    StorageCleanupService,
    R2CleanupQueueService,
    R2ObjectReferenceService,
  ],
})
export class StorageModule {}

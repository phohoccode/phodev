import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NotificationsModule } from '../notifications/notifications.module';
import { R2CleanupAlertService } from './r2-cleanup-alert.service';
import { R2CleanupOperationsController } from './r2-cleanup-operations.controller';
import { R2CleanupOperationsService } from './r2-cleanup-operations.service';
import { R2CleanupWorker } from './r2-cleanup.worker';
import { StorageModule } from './storage.module';

@Module({
  imports: [ConfigModule, StorageModule, NotificationsModule],
  controllers: [R2CleanupOperationsController],
  providers: [
    R2CleanupOperationsService,
    R2CleanupAlertService,
    R2CleanupWorker,
  ],
  exports: [R2CleanupOperationsService, R2CleanupWorker],
})
export class R2CleanupOperationsModule {}

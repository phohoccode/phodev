import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { R2StorageDriver } from './drivers/r2-storage.driver';
import { StorageService } from './storage.service';
import { StorageCleanupService } from './storage-cleanup.service';

@Module({
  imports: [ConfigModule],
  providers: [R2StorageDriver, StorageService, StorageCleanupService],
  exports: [StorageService, StorageCleanupService],
})
export class StorageModule {}

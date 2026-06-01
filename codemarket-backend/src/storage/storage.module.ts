import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { R2StorageDriver } from './drivers/r2-storage.driver';
import { StorageService } from './storage.service';

@Module({
  imports: [ConfigModule],
  providers: [R2StorageDriver, StorageService],
  exports: [StorageService],
})
export class StorageModule {}

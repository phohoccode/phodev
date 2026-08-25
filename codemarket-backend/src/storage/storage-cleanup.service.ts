import { Injectable, Logger } from '@nestjs/common';
import { StorageService } from './storage.service';

export type StorageCleanupRequest = {
  bucket: string;
  key: string;
  entityType: string;
  entityId?: string;
  reason: string;
  attempt?: number;
};

@Injectable()
export class StorageCleanupService {
  private readonly logger = new Logger(StorageCleanupService.name);

  constructor(private readonly storageService: StorageService) {}

  async safeDeleteObject(request: StorageCleanupRequest): Promise<boolean> {
    try {
      await this.storageService.deleteObject(request.bucket, request.key);
      return true;
    } catch (error) {
      this.logger.error(
        JSON.stringify({
          event: 'r2_cleanup_failed',
          bucket: request.bucket,
          key: request.key,
          entityType: request.entityType,
          entityId: request.entityId ?? null,
          reason: request.reason,
          attempt: request.attempt ?? 1,
          error: error instanceof Error ? error.message : 'unknown error',
        }),
      );
      return false;
    }
  }
}

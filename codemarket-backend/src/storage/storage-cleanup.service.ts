import { Injectable, Logger } from '@nestjs/common';
import { R2CleanupQueueService } from './r2-cleanup-queue.service';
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

  constructor(
    private readonly storageService: StorageService,
    private readonly cleanupQueue: R2CleanupQueueService,
  ) {}

  async safeDeleteObject(request: StorageCleanupRequest): Promise<boolean> {
    return (await this.cleanupObject(request)).deleted;
  }

  async cleanupObject(request: StorageCleanupRequest): Promise<{
    deleted: boolean;
    queued: boolean;
  }> {
    try {
      await this.storageService.deleteObject(request.bucket, request.key);
      return { deleted: true, queued: false };
    } catch (error) {
      if (this.isMissingObject(error)) {
        return { deleted: true, queued: false };
      }
      this.logger.error(
        JSON.stringify({
          event: 'r2_cleanup_failed',
          bucket: request.bucket,
          key: request.key,
          entityType: request.entityType,
          entityId: request.entityId ?? null,
          reason: request.reason,
          attempt: request.attempt ?? 1,
          error: this.cleanupQueue.safeErrorMessage(error),
        }),
      );
      let queued = false;
      try {
        await this.cleanupQueue.enqueue(request, error);
        queued = true;
      } catch (enqueueError) {
        this.logger.error(
          JSON.stringify({
            event: 'r2_cleanup_enqueue_failed',
            bucket: request.bucket,
            key: request.key,
            entityType: request.entityType,
            entityId: request.entityId ?? null,
            reason: request.reason,
            originalError: this.cleanupQueue.safeErrorMessage(error),
            enqueueError: this.cleanupQueue.safeErrorMessage(enqueueError),
          }),
        );
      }
      return { deleted: false, queued };
    }
  }

  private isMissingObject(error: unknown) {
    const candidate = error as {
      name?: string;
      code?: string;
      $metadata?: { httpStatusCode?: number };
    };
    return (
      candidate.name === 'NoSuchKey' ||
      candidate.code === 'NoSuchKey' ||
      candidate.code === 'NotFound' ||
      candidate.$metadata?.httpStatusCode === 404
    );
  }
}

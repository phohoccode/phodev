import { Injectable, Logger } from '@nestjs/common';
import type { StorageObject } from '../../storage/storage.interface';
import { StorageService } from '../../storage/storage.service';

export type UploadedDisputeAttachment = Pick<StorageObject, 'key'>;

@Injectable()
export class DisputeAttachmentCleanupService {
  private readonly logger = new Logger(DisputeAttachmentCleanupService.name);

  constructor(private readonly storageService: StorageService) {}

  async cleanupUploadedAttachments(
    uploaded: readonly UploadedDisputeAttachment[],
    operation: string,
  ) {
    await Promise.all(
      uploaded.map(async ({ key }) => {
        try {
          await this.storageService.deleteDisputeAttachment(key);
        } catch (error) {
          this.logger.error(
            JSON.stringify({
              event: 'dispute_attachment_cleanup_failed',
              operation,
              attachmentCount: 1,
              reason: error instanceof Error ? error.message : 'unknown error',
            }),
          );
        }
      }),
    );
  }
}

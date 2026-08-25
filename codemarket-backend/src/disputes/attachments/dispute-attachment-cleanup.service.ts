import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { StorageObject } from '../../storage/storage.interface';
import { StorageCleanupService } from '../../storage/storage-cleanup.service';
import { assertDisputeStorageKey } from '../../storage/storage-key.util';

export type UploadedDisputeAttachment = Pick<StorageObject, 'key'>;

@Injectable()
export class DisputeAttachmentCleanupService {
  constructor(
    private readonly storageCleanupService: StorageCleanupService,
    private readonly configService: ConfigService,
  ) {}

  async cleanupUploadedAttachments(
    uploaded: readonly UploadedDisputeAttachment[],
    operation: string,
  ) {
    await Promise.all(
      uploaded.map(async ({ key }) => {
        assertDisputeStorageKey(key);
        await this.storageCleanupService.safeDeleteObject({
          bucket: this.filesBucket(),
          key,
          entityType: 'dispute_attachment',
          reason: operation,
        });
      }),
    );
  }

  private filesBucket() {
    return (
      this.configService.get<string>('R2_FILES_BUCKET') ?? 'codemarket-files'
    );
  }
}

import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { R2StorageDriver } from './drivers/r2-storage.driver';
import type { StorageDriver, StorageUploadFile, UploadOptions } from './storage.interface';

@Injectable()
export class StorageService implements StorageDriver {
  constructor(
    private readonly configService: ConfigService,
    private readonly r2StorageDriver: R2StorageDriver,
  ) {}

  uploadPublicImage(file: StorageUploadFile, options: UploadOptions) {
    return this.driver().uploadPublicImage(file, options);
  }

  uploadPrivateFile(file: StorageUploadFile, options: UploadOptions) {
    return this.driver().uploadPrivateFile(file, options);
  }

  uploadDisputeAttachment(file: StorageUploadFile, disputeId: string) {
    return this.driver().uploadDisputeAttachment(file, disputeId);
  }

  deleteObject(bucket: string, key: string) {
    return this.driver().deleteObject(bucket, key);
  }

  listObjects(bucket: string, continuationToken?: string, maxKeys?: number) {
    return this.driver().listObjects(bucket, continuationToken, maxKeys);
  }

  deleteDisputeAttachment(key: string) {
    return this.driver().deleteDisputeAttachment(key);
  }

  getPublicImageUrl(key: string) {
    return this.driver().getPublicImageUrl(key);
  }

  getSignedDownloadUrl(key: string, expiresIn?: number) {
    return this.driver().getSignedDownloadUrl(key, expiresIn);
  }

  streamPrivateFile(key: string) {
    return this.driver().streamPrivateFile(key);
  }

  streamDisputeAttachment(key: string) {
    return this.driver().streamDisputeAttachment(key);
  }

  private driver() {
    const driver = this.configService.get<string>('UPLOAD_DRIVER') ?? 'r2';
    if (driver !== 'r2') {
      throw new BadRequestException(`Unsupported upload driver: ${driver}`);
    }
    return this.r2StorageDriver;
  }
}

import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { R2StorageDriver } from './drivers/r2-storage.driver';
import type { DirectUploadOptions, StorageBucketKind, StorageDriver, StorageUploadFile, UploadOptions, VerifyDirectUploadOptions } from './storage.interface';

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

  createPrivateUploadSession(options: DirectUploadOptions) {
    return this.driver().createPrivateUploadSession(options);
  }

  verifyPrivateUpload(options: VerifyDirectUploadOptions) {
    return this.driver().verifyPrivateUpload(options);
  }

  deleteObject(bucket: string, key: string) {
    return this.driver().deleteObject(bucket, key);
  }

  listObjects(bucket: string, continuationToken?: string, maxKeys?: number, prefix?: string) {
    return this.driver().listObjects(bucket, continuationToken, maxKeys, prefix);
  }

  resolveBucket(kind: StorageBucketKind) {
    return kind === 'PUBLIC_IMAGES' ? this.imagesBucket() : this.filesBucket();
  }

  logicalBucketFor(bucket: string): StorageBucketKind | null {
    if (bucket === this.imagesBucket()) return 'PUBLIC_IMAGES';
    if (bucket === this.filesBucket()) return 'PRIVATE_FILES';
    return null;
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
      throw new BadRequestException('Cấu hình tải tệp lên chưa được hỗ trợ.');
    }
    return this.r2StorageDriver;
  }

  private imagesBucket() {
    return this.configService.get<string>('R2_IMAGES_BUCKET') ?? 'codemarket-images';
  }

  private filesBucket() {
    return this.configService.get<string>('R2_FILES_BUCKET') ?? 'codemarket-files';
  }
}

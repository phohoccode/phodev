import type { Readable } from 'stream';

export type StorageUploadFile = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
};

export type StorageObject = {
  driver: 'r2';
  bucket: string;
  key: string;
  url?: string;
  originalName: string;
  mimeType: string;
  size: number;
  ext: string;
};

export type UploadOptions = {
  keyPrefix: string;
  allowedExts: string[];
  allowedMimeTypes?: string[];
  maxSizeBytes: number;
};

export type DirectUploadOptions = UploadOptions & {
  fileName: string;
  mimeType: string;
  fileSize: number;
  context: string;
};

export type DirectUploadSession = {
  uploadId: string;
  uploadUrl: string;
  expiresAt: string;
  headers: Record<string, string>;
};

export type VerifyDirectUploadOptions = UploadOptions & {
  uploadId: string;
  context: string;
};

export type PrivateFileStream = {
  stream: Readable;
  contentLength?: number;
  contentType?: string;
};

export type StorageListedObject = {
  key: string;
  size: number;
  lastModified?: Date;
};

export type StorageListPage = {
  objects: StorageListedObject[];
  continuationToken?: string;
};

export type StorageBucketKind = 'PUBLIC_IMAGES' | 'PRIVATE_FILES';

export interface StorageDriver {
  uploadPublicImage(file: StorageUploadFile, options: UploadOptions): Promise<StorageObject>;
  uploadPrivateFile(file: StorageUploadFile, options: UploadOptions): Promise<StorageObject>;
  uploadDisputeAttachment(file: StorageUploadFile, disputeId: string): Promise<StorageObject>;
  createPrivateUploadSession(options: DirectUploadOptions): Promise<DirectUploadSession>;
  verifyPrivateUpload(options: VerifyDirectUploadOptions): Promise<StorageObject>;
  deleteObject(bucket: string, key: string): Promise<void>;
  listObjects(bucket: string, continuationToken?: string, maxKeys?: number, prefix?: string): Promise<StorageListPage>;
  deleteDisputeAttachment(key: string): Promise<void>;
  getPublicImageUrl(key: string): string;
  getSignedDownloadUrl(key: string, expiresIn?: number): Promise<string>;
  streamPrivateFile(key: string): Promise<PrivateFileStream>;
  streamDisputeAttachment(key: string): Promise<PrivateFileStream>;
}

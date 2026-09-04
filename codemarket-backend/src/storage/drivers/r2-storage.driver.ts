import { BadRequestException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "crypto";
import * as path from "path";
import type { Readable } from "stream";
import type {
  DirectUploadOptions,
  DirectUploadSession,
  PrivateFileStream,
  StorageDriver,
  StorageObject,
  StorageUploadFile,
  UploadOptions,
  VerifyDirectUploadOptions,
} from "../storage.interface";
import {
  DISPUTE_ATTACHMENT_ALLOWED_EXTENSIONS,
  DISPUTE_ATTACHMENT_ALLOWED_MIME_TYPES,
} from "../../disputes/attachments/dispute-attachment.constants";
import {
  resolveDisputeAttachmentLimits,
  validateDisputeAttachmentFile,
} from "../../disputes/attachments/dispute-attachment.validation";
import {
  assertDisputeStorageKey,
  buildDisputeStorageKeyPrefix,
} from "../storage-key.util";

@Injectable()
export class R2StorageDriver implements StorageDriver {
  private client?: S3Client;

  constructor(private readonly configService: ConfigService) {}

  async uploadPublicImage(file: StorageUploadFile, options: UploadOptions) {
    return this.upload(file, this.imagesBucket(), options, true);
  }

  async uploadPrivateFile(file: StorageUploadFile, options: UploadOptions) {
    return this.upload(file, this.filesBucket(), options, false);
  }

  async uploadDisputeAttachment(file: StorageUploadFile, disputeId: string) {
    const limits = resolveDisputeAttachmentLimits(this.configService);
    validateDisputeAttachmentFile(file, limits);

    return this.upload(
      file,
      this.filesBucket(),
      {
        keyPrefix: buildDisputeStorageKeyPrefix(disputeId),
        allowedExts: [...DISPUTE_ATTACHMENT_ALLOWED_EXTENSIONS],
        allowedMimeTypes: [...DISPUTE_ATTACHMENT_ALLOWED_MIME_TYPES],
        maxSizeBytes: limits.maxSizeBytes,
      },
      false,
    );
  }

  async createPrivateUploadSession(
    options: DirectUploadOptions,
  ): Promise<DirectUploadSession> {
    const ext = this.validateUploadMetadata(options);
    const uploadId = `${randomUUID()}${ext}`;
    const key = this.directUploadKey(options.keyPrefix, uploadId);
    const expiresIn = this.directUploadExpiresIn();
    const headers = {
      "Content-Type": options.mimeType || "application/octet-stream",
      "If-None-Match": "*",
    };
    const command = new PutObjectCommand({
      Bucket: this.filesBucket(),
      Key: key,
      ContentType: headers["Content-Type"],
      IfNoneMatch: headers["If-None-Match"],
      Metadata: {
        uploadId,
        originalName: Buffer.from(options.fileName).toString("base64"),
        expectedSize: String(options.fileSize),
        uploadContext: Buffer.from(options.context).toString("base64"),
      },
    });

    return {
      uploadId,
      uploadUrl: await getSignedUrl(this.getClient(), command, { expiresIn }),
      expiresAt: new Date(Date.now() + expiresIn * 1_000).toISOString(),
      headers,
    };
  }

  async verifyPrivateUpload(
    options: VerifyDirectUploadOptions,
  ): Promise<StorageObject> {
    if (!this.isValidUploadId(options.uploadId)) {
      throw new BadRequestException("Phiên tải tệp không hợp lệ.");
    }
    const key = this.directUploadKey(options.keyPrefix, options.uploadId);
    let result;
    try {
      result = await this.getClient().send(
        new HeadObjectCommand({ Bucket: this.filesBucket(), Key: key }),
      );
    } catch {
      throw new BadRequestException(
        "Không tìm thấy tệp đã tải lên hoặc phiên tải tệp đã hết hạn.",
      );
    }

    const metadata = result.Metadata ?? {};
    const originalName = this.decodeUploadMetadata(metadata.originalname);
    const context = this.decodeUploadMetadata(metadata.uploadcontext);
    const expectedSize = Number(metadata.expectedsize);
    const actualSize = Number(result.ContentLength);
    const mimeType = result.ContentType || "application/octet-stream";
    const ext = path.extname(options.uploadId).toLowerCase();

    if (
      metadata.uploadid !== options.uploadId ||
      context !== options.context ||
      !originalName ||
      path.extname(originalName).toLowerCase() !== ext ||
      !Number.isSafeInteger(expectedSize) ||
      expectedSize <= 0 ||
      actualSize !== expectedSize
    ) {
      throw new BadRequestException(
        "Tệp đã tải lên không khớp với phiên tải tệp.",
      );
    }
    this.validateUploadMetadata({
      ...options,
      fileName: originalName,
      fileSize: actualSize,
      mimeType,
    });

    return {
      driver: "r2",
      bucket: this.filesBucket(),
      key,
      originalName,
      mimeType,
      size: actualSize,
      ext,
    };
  }

  async deleteObject(bucket: string, key: string) {
    await this.getClient().send(
      new DeleteObjectCommand({ Bucket: bucket, Key: key }),
    );
  }

  async listObjects(
    bucket: string,
    continuationToken?: string,
    maxKeys = 1000,
    prefix?: string,
  ) {
    const result = await this.getClient().send(
      new ListObjectsV2Command({
        Bucket: bucket,
        ContinuationToken: continuationToken,
        MaxKeys: Math.max(1, Math.min(1000, Math.floor(maxKeys))),
        Prefix: prefix,
      }),
    );

    return {
      objects: (result.Contents ?? [])
        .filter((object): object is typeof object & { Key: string } =>
          Boolean(object.Key),
        )
        .map((object) => ({
          key: object.Key,
          size: object.Size ?? 0,
          lastModified: object.LastModified,
        })),
      continuationToken: result.IsTruncated
        ? result.NextContinuationToken
        : undefined,
    };
  }

  async deleteDisputeAttachment(key: string) {
    assertDisputeStorageKey(key);
    await this.deleteObject(this.filesBucket(), key);
  }

  getPublicImageUrl(key: string) {
    const publicBase = this.configService
      .get<string>("R2_PUBLIC_IMAGES_URL")
      ?.replace(/\/$/, "");
    if (!publicBase) {
      throw new BadRequestException(
        "R2_PUBLIC_IMAGES_URL is required for public images",
      );
    }
    return `${publicBase}/${key}`;
  }

  async getSignedDownloadUrl(key: string, expiresIn?: number) {
    const command = new GetObjectCommand({
      Bucket: this.filesBucket(),
      Key: key,
    });
    return getSignedUrl(this.getClient(), command, {
      expiresIn:
        expiresIn ??
        Number(
          this.configService.get<string>("R2_SIGNED_URL_EXPIRES_IN") ?? 300,
        ),
    });
  }

  async streamPrivateFile(key: string): Promise<PrivateFileStream> {
    return this.readPrivateFile(key);
  }

  async streamDisputeAttachment(key: string): Promise<PrivateFileStream> {
    assertDisputeStorageKey(key);
    return this.readPrivateFile(key);
  }

  private async readPrivateFile(key: string): Promise<PrivateFileStream> {
    const result = await this.getClient().send(
      new GetObjectCommand({ Bucket: this.filesBucket(), Key: key }),
    );

    if (!result.Body) {
      throw new BadRequestException(
        "Không thể đọc tệp nguồn. Vui lòng thử lại sau.",
      );
    }

    return {
      stream: result.Body as Readable,
      contentLength: result.ContentLength,
      contentType: result.ContentType,
    };
  }

  formatBytes(bytes: number, decimals = 2): string {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    const value = bytes / Math.pow(k, i);
    return `${parseFloat(value.toFixed(decimals))} ${sizes[i]}`;
  }

  private async upload(
    file: StorageUploadFile,
    bucket: string,
    options: UploadOptions,
    isPublicImage: boolean,
  ): Promise<StorageObject> {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!options.allowedExts.includes(ext)) {
      throw new BadRequestException(
        `Dinh dang file khong hop le. Chi ho tro ${options.allowedExts.join(", ")}`,
      );
    }
    if (
      options.allowedMimeTypes?.length &&
      !options.allowedMimeTypes.includes(file.mimetype)
    ) {
      throw new BadRequestException(
        "Loại file không được phép tải lên. Vui lòng chọn file khác.",
      );
    }
    if (file.size > options.maxSizeBytes) {
      throw new BadRequestException(
        `Kích thước file vượt quá giới hạn ${this.formatBytes(options.maxSizeBytes)}`,
      );
    }

    const safePrefix = options.keyPrefix.replace(/^\/+|\/+$/g, "");
    const key = `${safePrefix}/${randomUUID()}${ext}`;

    await this.getClient().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype || "application/octet-stream",
        Metadata: {
          originalName: Buffer.from(file.originalname).toString("base64"),
        },
      }),
    );

    return {
      driver: "r2",
      bucket,
      key,
      url: isPublicImage ? this.getPublicImageUrl(key) : undefined,
      originalName: file.originalname,
      mimeType: file.mimetype || "application/octet-stream",
      size: file.size,
      ext,
    };
  }

  private validateUploadMetadata(options: DirectUploadOptions) {
    const ext = path.extname(options.fileName).toLowerCase();
    if (!options.allowedExts.includes(ext)) {
      throw new BadRequestException(
        `Dinh dang file khong hop le. Chi ho tro ${options.allowedExts.join(", ")}`,
      );
    }
    if (
      options.allowedMimeTypes?.length &&
      !options.allowedMimeTypes.includes(options.mimeType)
    ) {
      throw new BadRequestException(
        "Loại file không được phép tải lên. Vui lòng chọn file khác.",
      );
    }
    if (
      !Number.isSafeInteger(options.fileSize) ||
      options.fileSize <= 0 ||
      options.fileSize > options.maxSizeBytes
    ) {
      throw new BadRequestException(
        `Kích thước file vượt quá giới hạn ${this.formatBytes(options.maxSizeBytes)}`,
      );
    }
    return ext;
  }

  private directUploadKey(keyPrefix: string, uploadId: string) {
    const safePrefix = keyPrefix.replace(/^\/+|\/+$/g, "");
    if (!safePrefix || safePrefix.includes("..") || safePrefix.includes("\\")) {
      throw new BadRequestException("Storage prefix không hợp lệ.");
    }
    return `${safePrefix}/${uploadId}`;
  }

  private isValidUploadId(value: string) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(zip|rar)$/i.test(
      value,
    );
  }

  private decodeUploadMetadata(value?: string) {
    if (!value) return "";
    try {
      return Buffer.from(value, "base64").toString("utf8");
    } catch {
      return "";
    }
  }

  private directUploadExpiresIn() {
    const configured = Number(
      this.configService.get<string>("R2_UPLOAD_URL_EXPIRES_IN") ?? 600,
    );
    if (!Number.isFinite(configured)) return 600;
    return Math.max(60, Math.min(900, Math.floor(configured)));
  }

  private endpoint() {
    return (
      this.configService.get<string>("R2_ENDPOINT") ||
      `https://${this.required("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`
    );
  }

  private getClient() {
    if (!this.client) {
      this.client = new S3Client({
        region: "auto",
        endpoint: this.endpoint(),
        forcePathStyle: true,
        requestChecksumCalculation: "WHEN_REQUIRED",
        credentials: {
          accessKeyId: this.required("R2_ACCESS_KEY_ID"),
          secretAccessKey: this.required("R2_SECRET_ACCESS_KEY"),
        },
      });
    }
    return this.client;
  }

  private imagesBucket() {
    return (
      this.configService.get<string>("R2_IMAGES_BUCKET") ?? "codemarket-images"
    );
  }

  private filesBucket() {
    return (
      this.configService.get<string>("R2_FILES_BUCKET") ?? "codemarket-files"
    );
  }

  private required(key: string) {
    const value = this.configService.get<string>(key);
    if (!value) throw new BadRequestException(`${key} is not configured`);
    return value;
  }
}

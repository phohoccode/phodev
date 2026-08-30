import { BadRequestException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "crypto";
import * as path from "path";
import type { Readable } from "stream";
import type {
  PrivateFileStream,
  StorageDriver,
  StorageObject,
  StorageUploadFile,
  UploadOptions,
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
      throw new BadRequestException("Không thể đọc tệp nguồn. Vui lòng thử lại sau.");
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

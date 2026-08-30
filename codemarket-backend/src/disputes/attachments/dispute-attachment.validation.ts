import { BadRequestException } from '@nestjs/common';
import * as path from 'path';
import type { StorageUploadFile } from '../../storage/storage.interface';
import {
  DISPUTE_ATTACHMENT_ALLOWED_EXTENSIONS,
  DISPUTE_ATTACHMENT_ALLOWED_MIME_TYPES,
  DISPUTE_ATTACHMENT_MIME_EXTENSIONS,
  DISPUTE_ATTACHMENT_MAX_FILES,
  DISPUTE_ATTACHMENT_MAX_SIZE_BYTES,
  DISPUTE_ATTACHMENT_MAX_FILES_CONFIG_KEY,
  DISPUTE_ATTACHMENT_MAX_SIZE_MB_CONFIG_KEY,
} from './dispute-attachment.constants';

export type DisputeAttachmentLimits = {
  maxFiles: number;
  maxSizeBytes: number;
};

type ConfigValueReader = {
  get(propertyPath: string): unknown;
};

export function resolveDisputeAttachmentLimits(
  config?: ConfigValueReader,
): DisputeAttachmentLimits {
  const maxFiles = readPositiveInteger(
    config?.get(DISPUTE_ATTACHMENT_MAX_FILES_CONFIG_KEY),
    DISPUTE_ATTACHMENT_MAX_FILES,
  );
  const maxSizeMb = readPositiveNumber(
    config?.get(DISPUTE_ATTACHMENT_MAX_SIZE_MB_CONFIG_KEY),
    DISPUTE_ATTACHMENT_MAX_SIZE_BYTES / (1024 * 1024),
  );

  return { maxFiles, maxSizeBytes: maxSizeMb * 1024 * 1024 };
}

export function isAllowedDisputeAttachmentMimeType(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    (DISPUTE_ATTACHMENT_ALLOWED_MIME_TYPES as readonly string[]).includes(value)
  );
}

export function isAllowedDisputeAttachmentExtension(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    (DISPUTE_ATTACHMENT_ALLOWED_EXTENSIONS as readonly string[]).includes(
      value.toLowerCase(),
    )
  );
}

export function validateDisputeAttachmentFile(
  file: Pick<StorageUploadFile, 'originalname' | 'mimetype' | 'size'> | null | undefined,
  limits = resolveDisputeAttachmentLimits(),
) {
  if (!file) {
    throw new BadRequestException('Vui lòng chọn tệp đính kèm tranh chấp.');
  }

  validateDisputeAttachmentFileType(file);

  if (!Number.isSafeInteger(file.size) || file.size < 0) {
    throw new BadRequestException('Kích thước tệp đính kèm tranh chấp không hợp lệ.');
  }

  if (file.size > limits.maxSizeBytes) {
    throw new BadRequestException('Tệp đính kèm tranh chấp vượt quá dung lượng cho phép.');
  }
}

export function validateDisputeAttachmentFileType(
  file: Pick<StorageUploadFile, 'originalname' | 'mimetype'> | null | undefined,
) {
  if (!file) {
    throw new BadRequestException('Vui lòng chọn tệp đính kèm tranh chấp.');
  }

  const extension = path.extname(file.originalname).toLowerCase();
  if (!isAllowedDisputeAttachmentExtension(extension)) {
    throw new BadRequestException('Phần mở rộng tệp đính kèm tranh chấp không hợp lệ.');
  }

  if (!isAllowedDisputeAttachmentMimeType(file.mimetype)) {
    throw new BadRequestException('Định dạng tệp đính kèm tranh chấp không hợp lệ.');
  }

  const extensionsForMime = DISPUTE_ATTACHMENT_MIME_EXTENSIONS[file.mimetype];
  if (!extensionsForMime?.includes(extension)) {
    throw new BadRequestException('Định dạng và phần mở rộng tệp đính kèm không khớp.');
  }
}

export function validateDisputeAttachmentFiles(
  files: readonly (Pick<StorageUploadFile, 'originalname' | 'mimetype' | 'size'> | null | undefined)[],
  limits = resolveDisputeAttachmentLimits(),
) {
  if (files.length > limits.maxFiles) {
    throw new BadRequestException('Số lượng tệp đính kèm tranh chấp vượt quá giới hạn.');
  }

  files.forEach((file) => validateDisputeAttachmentFile(file, limits));
}

function readPositiveInteger(value: unknown, fallback: number) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function readPositiveNumber(value: unknown, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

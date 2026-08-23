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
    throw new BadRequestException('A dispute attachment file is required.');
  }

  validateDisputeAttachmentFileType(file);

  if (!Number.isSafeInteger(file.size) || file.size < 0) {
    throw new BadRequestException('Invalid dispute attachment size.');
  }

  if (file.size > limits.maxSizeBytes) {
    throw new BadRequestException('Dispute attachment exceeds the size limit.');
  }
}

export function validateDisputeAttachmentFileType(
  file: Pick<StorageUploadFile, 'originalname' | 'mimetype'> | null | undefined,
) {
  if (!file) {
    throw new BadRequestException('A dispute attachment file is required.');
  }

  const extension = path.extname(file.originalname).toLowerCase();
  if (!isAllowedDisputeAttachmentExtension(extension)) {
    throw new BadRequestException('Invalid dispute attachment file extension.');
  }

  if (!isAllowedDisputeAttachmentMimeType(file.mimetype)) {
    throw new BadRequestException('Invalid dispute attachment MIME type.');
  }

  const extensionsForMime = DISPUTE_ATTACHMENT_MIME_EXTENSIONS[file.mimetype];
  if (!extensionsForMime?.includes(extension)) {
    throw new BadRequestException('Dispute attachment MIME type and extension do not match.');
  }
}

export function validateDisputeAttachmentFiles(
  files: readonly (Pick<StorageUploadFile, 'originalname' | 'mimetype' | 'size'> | null | undefined)[],
  limits = resolveDisputeAttachmentLimits(),
) {
  if (files.length > limits.maxFiles) {
    throw new BadRequestException('Too many dispute attachments.');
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

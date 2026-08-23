import { createHash, randomUUID } from 'crypto';
import * as path from 'path';
import type { StorageObject } from '../../storage/storage.interface';
import { isDisputeStorageKey } from '../../storage/storage-key.util';
import {
  DISPUTE_ATTACHMENT_ALLOWED_EXTENSIONS,
  DISPUTE_ATTACHMENT_ALLOWED_MIME_TYPES,
  DISPUTE_ATTACHMENT_MIME_EXTENSIONS,
} from './dispute-attachment.constants';
import { sanitizeDisputeAttachmentFilename } from './dispute-attachment.filename';

export type DisputeAttachmentMetadata = {
  id: string;
  storageKey: string;
  originalName: string;
  mimeType: string;
  size: number;
};

export type DisputeAttachmentPublicMetadata = {
  id: string;
  originalName: string;
  mimeType: string;
  size: number;
};

type JsonRecord = Record<string, unknown>;

export function createDisputeAttachmentMetadata(
  stored: Pick<StorageObject, 'key' | 'originalName' | 'mimeType' | 'size'>,
): DisputeAttachmentMetadata {
  if (!isDisputeStorageKey(stored.key)) {
    throw new Error('Storage returned an invalid dispute attachment key.');
  }

  return {
    id: randomUUID(),
    storageKey: stored.key,
    originalName: sanitizeDisputeAttachmentFilename(stored.originalName),
    mimeType: stored.mimeType,
    size: stored.size,
  };
}

export function normalizeDisputeAttachmentMetadata(
  value: unknown,
): DisputeAttachmentMetadata[] {
  return attachmentCandidates(value)
    .map(normalizeOne)
    .filter((item): item is DisputeAttachmentMetadata => item !== null);
}

export function toPublicDisputeAttachmentMetadata(
  value: unknown,
): DisputeAttachmentPublicMetadata[] {
  return normalizeDisputeAttachmentMetadata(value).map(
    ({ id, originalName, mimeType, size }) => ({
      id,
      originalName,
      mimeType,
      size,
    }),
  );
}

function attachmentCandidates(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (!isRecord(value)) return [];

  if (Array.isArray(value.attachments)) return value.attachments;
  return [value];
}

function normalizeOne(value: unknown): DisputeAttachmentMetadata | null {
  if (!isRecord(value)) return null;

  const storageKey =
    readString(value.storageKey) ??
    readString(value.storage_key) ??
    readString(value.storageReference) ??
    readString(value.key);
  const originalName =
    readString(value.originalName) ??
    readString(value.original_name) ??
    readString(value.originalFilename) ??
    readString(value.original_filename) ??
    readString(value.fileName) ??
    readString(value.file_name);
  const mimeType = readString(value.mimeType) ?? readString(value.mime_type);
  const size = readSize(value.size);
  const extension = originalName ? path.extname(originalName).toLowerCase() : '';

  if (
    !storageKey ||
    !isDisputeStorageKey(storageKey) ||
    !originalName ||
    !mimeType ||
    !isAllowedMimeType(mimeType) ||
    !isAllowedExtension(extension) ||
    !DISPUTE_ATTACHMENT_MIME_EXTENSIONS[mimeType]?.includes(extension) ||
    size === null
  ) {
    return null;
  }

  const suppliedId = readString(value.id);
  const id = isSafeAttachmentId(suppliedId)
    ? suppliedId
    : legacyAttachmentId(storageKey);

  return {
    id,
    storageKey,
    originalName: sanitizeDisputeAttachmentFilename(originalName),
    mimeType,
    size,
  };
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function readSize(value: unknown) {
  const numberValue =
    typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isSafeInteger(numberValue) && numberValue >= 0 ? numberValue : null;
}

function isAllowedMimeType(value: string) {
  return (DISPUTE_ATTACHMENT_ALLOWED_MIME_TYPES as readonly string[]).includes(value);
}

function isAllowedExtension(value: string) {
  return (DISPUTE_ATTACHMENT_ALLOWED_EXTENSIONS as readonly string[]).includes(value);
}

function isSafeAttachmentId(value: string | null): value is string {
  return Boolean(value && /^[A-Za-z0-9_-]{1,128}$/.test(value));
}

function legacyAttachmentId(storageKey: string) {
  return `legacy-${createHash('sha256')
    .update(`dispute-attachment:${storageKey}`)
    .digest('hex')
    .slice(0, 32)}`;
}

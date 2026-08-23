export const DISPUTE_ATTACHMENT_ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const DISPUTE_ATTACHMENT_ALLOWED_EXTENSIONS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.pdf',
] as const;

export const DISPUTE_ATTACHMENT_MAX_FILES = 5;
export const DISPUTE_ATTACHMENT_MAX_SIZE_BYTES = 10 * 1024 * 1024;
export const DISPUTE_ATTACHMENT_STORAGE_PREFIX = 'disputes';

export const DISPUTE_ATTACHMENT_MAX_FILES_CONFIG_KEY =
  'DISPUTE_ATTACHMENT_MAX_FILES';
export const DISPUTE_ATTACHMENT_MAX_SIZE_MB_CONFIG_KEY =
  'DISPUTE_ATTACHMENT_MAX_SIZE_MB';

export const DISPUTE_ATTACHMENT_MIME_EXTENSIONS: Record<string, readonly string[]> = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'application/pdf': ['.pdf'],
};

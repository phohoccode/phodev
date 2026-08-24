import { DISPUTE_ATTACHMENT_STORAGE_PREFIX } from '../disputes/attachments/dispute-attachment.constants';

const STORAGE_SEGMENT_PATTERN = /^[A-Za-z0-9_-]+$/;
const STORAGE_OBJECT_PATTERN = /^[A-Za-z0-9_-]+\.[a-z0-9]+$/i;

export function buildDisputeStorageKeyPrefix(disputeId: string) {
  if (!STORAGE_SEGMENT_PATTERN.test(disputeId)) {
    throw new Error('Invalid dispute id for storage key generation.');
  }

  return `${DISPUTE_ATTACHMENT_STORAGE_PREFIX}/${disputeId}`;
}

export function isDisputeStorageKey(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim()) return false;

  const segments = value.split('/');
  return (
    segments.length === 3 &&
    segments[0] === DISPUTE_ATTACHMENT_STORAGE_PREFIX &&
    STORAGE_SEGMENT_PATTERN.test(segments[1]) &&
    STORAGE_OBJECT_PATTERN.test(segments[2])
  );
}

export function isDisputeStorageKeyForDispute(
  value: unknown,
  disputeId: string,
): value is string {
  return (
    isDisputeStorageKey(value) &&
    value.startsWith(`${DISPUTE_ATTACHMENT_STORAGE_PREFIX}/${disputeId}/`)
  );
}

export function assertDisputeStorageKey(value: string) {
  if (!isDisputeStorageKey(value)) {
    throw new Error('Invalid dispute attachment storage key.');
  }

  return value;
}

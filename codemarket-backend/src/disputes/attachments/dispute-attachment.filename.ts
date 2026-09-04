import {
  buildContentDisposition,
  sanitizeDownloadFilename,
} from '../../common/http/content-disposition.util';

export function sanitizeDisputeAttachmentFilename(
  value: unknown,
  fallback = 'attachment',
) {
  return sanitizeDownloadFilename(value, fallback);
}

export function buildDisputeAttachmentContentDisposition(
  filename: unknown,
  disposition: 'attachment' | 'inline' = 'attachment',
) {
  return buildContentDisposition(filename, disposition, 'attachment');
}

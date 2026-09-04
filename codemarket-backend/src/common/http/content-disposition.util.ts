const CONTROL_CHARACTER_PATTERN = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g;
const PATH_SEPARATOR_PATTERN = /[\\/\u2044\u2215\u29f8\uff0f\uff3c]/g;

export function sanitizeDownloadFilename(
  value: unknown,
  fallback = 'download',
) {
  const normalized = String(value ?? '')
    .normalize('NFKC')
    .replace(CONTROL_CHARACTER_PATTERN, '')
    .replace(PATH_SEPARATOR_PATTERN, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 255);

  if (!normalized || normalized === '.' || normalized === '..') {
    return fallback;
  }

  return normalized;
}

export function buildContentDisposition(
  filename: unknown,
  disposition: 'attachment' | 'inline' = 'attachment',
  fallback = 'download',
) {
  const safeFilename = sanitizeDownloadFilename(filename, fallback);
  const asciiFilename =
    safeFilename
      .replace(/[^\x20-\x7e]/g, '_')
      .replace(/["\\;]/g, '_')
      .trim() || fallback;

  return `${disposition}; filename="${asciiFilename}"; filename*=UTF-8''${encodeURIComponent(safeFilename)}`;
}

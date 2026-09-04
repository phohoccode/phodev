export const PRODUCT_SOURCE_UPLOAD_METADATA = {
  uploadId: "uploadid",
  originalName: "originalname",
  expectedSize: "expectedsize",
  uploadContext: "uploadcontext",
} as const;

export function normalizeProductSourceExtension(value: string) {
  const extension = value.trim().toLowerCase().replace(/^\.+/, "");
  return extension ? `.${extension}` : "";
}

export function parseProductSourceExpectedSize(value: unknown) {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) ? value : Number.NaN;
  }
  if (typeof value !== "string" || !/^-?\d+$/.test(value)) {
    return Number.NaN;
  }
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : Number.NaN;
}

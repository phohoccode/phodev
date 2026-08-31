import type { DisputeAttachment } from "@/services/post-purchase";

const IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export type AttachmentPreviewStatus = "idle" | "loading" | "ready" | "error";

export type ViewerImage = {
  id: string;
  src: string;
  alt: string;
};

export function normalizedMimeType(mimeType: string): string {
  return mimeType.split(";", 1)[0].trim().toLowerCase();
}

export function isPreviewableImage(
  attachment: Pick<DisputeAttachment, "mimeType">,
): boolean {
  const mimeType = normalizedMimeType(attachment.mimeType);
  return mimeType.startsWith("image/") && IMAGE_MIME_TYPES.has(mimeType);
}

export function isPdfAttachment(
  attachment: Pick<DisputeAttachment, "mimeType">,
): boolean {
  return normalizedMimeType(attachment.mimeType) === "application/pdf";
}

export function formatAttachmentSize(size: number): string {
  if (!Number.isFinite(size) || size < 0) return "Không rõ dung lượng";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}


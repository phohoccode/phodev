import type { DisputeAttachment } from "@/types/marketplace";
import { API_BASE_URL } from "@/lib/constants";
import { getUserFacingApiMessage } from "@/lib/api";

export const DISPUTE_ATTACHMENT_MAX_FILES = 5;
export const DISPUTE_ATTACHMENT_MAX_SIZE_BYTES = 10 * 1024 * 1024;
export const DISPUTE_ATTACHMENT_ACCEPT =
  "image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf";

const MIME_EXTENSIONS: Record<string, readonly string[]> = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "application/pdf": [".pdf"],
};

export function validateDisputeAttachmentSelection(
  currentFiles: readonly File[],
  selectedFiles: readonly File[],
) {
  const accepted: File[] = [];
  const errors: string[] = [];
  const remainingSlots = DISPUTE_ATTACHMENT_MAX_FILES - currentFiles.length;

  if (remainingSlots <= 0) {
    return {
      accepted,
      errors: [`Chỉ được đính kèm tối đa ${DISPUTE_ATTACHMENT_MAX_FILES} tệp.`],
    };
  }

  for (const file of selectedFiles) {
    const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    const allowedExtensions = MIME_EXTENSIONS[file.type];

    if (!allowedExtensions?.includes(extension)) {
      errors.push(`${file.name}: chỉ hỗ trợ JPG, PNG, WEBP hoặc PDF.`);
      continue;
    }

    if (file.size > DISPUTE_ATTACHMENT_MAX_SIZE_BYTES) {
      errors.push(`${file.name}: vượt quá giới hạn 10 MB.`);
      continue;
    }

    if (file.size <= 0) {
      errors.push(`${file.name}: tệp rỗng hoặc không hợp lệ.`);
      continue;
    }

    accepted.push(file);
  }

  if (accepted.length > remainingSlots) {
    errors.push(`Chỉ có thể thêm ${remainingSlots} tệp nữa.`);
  }

  return {
    accepted: accepted.slice(0, remainingSlots),
    errors,
  };
}

export function formatAttachmentSize(size: number) {
  if (!Number.isFinite(size) || size < 0) return "Không rõ dung lượng";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export function isImageAttachment(
  attachment: Pick<DisputeAttachment, "mimeType">,
) {
  return attachment.mimeType.startsWith("image/");
}

export function disputeAttachmentUrl(disputeId: string, attachmentId: string) {
  return `${API_BASE_URL}/disputes/${encodeURIComponent(disputeId)}/attachments/${encodeURIComponent(attachmentId)}`;
}

export async function loadDisputeAttachment(
  disputeId: string,
  attachmentId: string,
) {
  const url = disputeAttachmentUrl(disputeId, attachmentId);
  const request = () => fetch(url, { credentials: "include" });
  let response = await request();

  if (response.status === 401) {
    const refreshed = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    if (refreshed.ok) response = await request();
  }

  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(
      getUserFacingApiMessage(
        response.status,
        payload,
        "Không thể tải tệp đính kèm.",
      ),
    );
  }

  return response.blob();
}

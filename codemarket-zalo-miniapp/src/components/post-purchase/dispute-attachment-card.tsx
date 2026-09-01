import { Button, Icon, Text } from "zmp-ui";
import type { DisputeAttachment } from "@/services/post-purchase";
import {
  formatAttachmentSize,
  isPdfAttachment,
  isPreviewableImage,
  type AttachmentPreviewStatus,
} from "./attachment-preview";

interface DisputeAttachmentCardProps {
  attachment: DisputeAttachment;
  previewStatus?: AttachmentPreviewStatus;
  error?: string;
  documentLoadingId?: string;
  onOpenImage: (attachment: DisputeAttachment) => void;
  onOpenDocument: (attachment: DisputeAttachment) => void;
}

export function DisputeAttachmentCard({
  attachment,
  previewStatus = "idle",
  error,
  documentLoadingId,
  onOpenImage,
  onOpenDocument,
}: DisputeAttachmentCardProps) {
  const image = isPreviewableImage(attachment);
  const pdf = isPdfAttachment(attachment);
  const supported = image || pdf;
  const actionLabel = image ? "Xem ảnh" : pdf ? "Mở tệp" : "Không hỗ trợ";
  const hasError = previewStatus === "error";
  const documentLoading = documentLoadingId === attachment.id;

  return (
    <div className="min-w-0 overflow-hidden rounded-mini-compact bg-surface-muted p-2.5">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="shrink-0 text-brand" aria-hidden="true">
          <Icon icon={image ? "zi-photo" : "zi-file"} size={18} />
        </span>
        <div className="min-w-0 flex-1 basis-36">
          <Text
            className="line-clamp-2 break-words text-sm leading-tight"
            title={attachment.originalName}
          >
            {attachment.originalName}
          </Text>
          <Text size="small" className="mt-0.5 block text-xs text-muted">
            {formatAttachmentSize(attachment.size)}
          </Text>
        </div>
        <Button
          className="max-w-full shrink-0"
          size="small"
          variant="secondary"
          prefixIcon={<Icon icon={image ? "zi-photo" : "zi-file"} size={18} />}
          loading={image ? previewStatus === "loading" : documentLoading}
          disabled={
            !supported ||
            previewStatus === "loading" ||
            (!image && documentLoadingId !== undefined)
          }
          aria-label={`${actionLabel} ${attachment.originalName}`}
          onClick={() => {
            if (image) onOpenImage(attachment);
            else if (pdf) onOpenDocument(attachment);
          }}
        >
          {actionLabel}
        </Button>
      </div>
      {hasError ? (
        <Text
          role="alert"
          className="mt-2 block break-words text-xs leading-normal text-danger"
        >
          {error ?? "Không thể hiển thị ảnh. Vui lòng thử lại."}
        </Text>
      ) : null}
    </div>
  );
}

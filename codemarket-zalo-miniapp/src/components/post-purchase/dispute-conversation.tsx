import { Text } from "zmp-ui";
import type { DisputeAttachment, DisputeComment } from "@/services/post-purchase";
import { DisputeAttachmentCard } from "./dispute-attachment-card";
import type { AttachmentPreviewStatus } from "./attachment-preview";

interface DisputeConversationProps {
  comments?: DisputeComment[];
  attachmentStates: Record<string, AttachmentPreviewStatus>;
  attachmentErrors: Record<string, string>;
  documentLoadingId?: string;
  onOpenImage: (attachment: DisputeAttachment) => void;
  onOpenDocument: (attachment: DisputeAttachment) => void;
}

export function DisputeConversation({
  comments,
  attachmentStates,
  attachmentErrors,
  documentLoadingId,
  onOpenImage,
  onOpenDocument,
}: DisputeConversationProps) {
  return (
    <>
      {comments?.length
        ? comments.map((comment) => (
            <div
              className="border-t border-line py-3 first:mt-2.5"
              key={comment.id}
            >
              <Text
                size="small"
                className="break-words [overflow-wrap:anywhere]"
              >
                <strong>
                  {comment.senderName ??
                    (comment.senderRole === "buyer"
                      ? "Bạn"
                      : "Bộ phận hỗ trợ")}
                </strong>{" "}
                ·{" "}
                {comment.createdAt
                  ? new Date(comment.createdAt).toLocaleString("vi-VN")
                  : ""}
              </Text>
              <Text className="mt-2.5 block whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed text-ink-soft">
                {comment.message}
              </Text>
              {comment.attachments?.length ? (
                <div className="mt-2.5 grid grid-cols-1 gap-2 xs:grid-cols-2">
                  {comment.attachments.map((attachment) => (
                    <DisputeAttachmentCard
                      key={attachment.id}
                      attachment={attachment}
                      previewStatus={attachmentStates[attachment.id]}
                      error={attachmentErrors[attachment.id]}
                      documentLoadingId={documentLoadingId}
                      onOpenImage={onOpenImage}
                      onOpenDocument={onOpenDocument}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          ))
        : null}
    </>
  );
}

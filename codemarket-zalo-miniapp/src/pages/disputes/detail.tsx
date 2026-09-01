import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, Button, Page, Text, useNavigate, useParams } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/feedback";
import {
  DisputeConversation,
  SecureImageViewer,
  useSecureAttachmentPreview,
  useSecureDocumentDownload,
} from "@/components/post-purchase";
import { StatusBadge } from "@/components/status-badge";
import {
  disputesApi,
  type Dispute,
  type DisputeAttachment,
} from "@/services/post-purchase";
import { getUserFacingErrorMessage } from "@/services/api/errors";
import { ROUTES } from "@/constants/routes";
import { disputeStatusLabel, disputeStatusVariant } from "@/utils/status";
import { useOverlayScrollLock } from "@/hooks/use-overlay-scroll-lock";

const cardClass =
  "mb-3.5 rounded-mini-lg border border-line bg-surface p-4 shadow-mini-soft";

function DisputeDetailContent() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const pageAnchorRef = useRef<HTMLSpanElement>(null);
  const requestVersionRef = useRef(0);
  const [dispute, setDispute] = useState<Dispute>();
  const [error, setError] = useState<string>();

  const load = useCallback(() => {
    const requestVersion = ++requestVersionRef.current;
    setDispute(undefined);
    setError(undefined);

    if (!id) {
      return;
    }

    disputesApi.get(id).then(
      (value) => {
        if (requestVersion === requestVersionRef.current) setDispute(value);
      },
      (reason: unknown) => {
        if (requestVersion === requestVersionRef.current) {
          setError(
            getUserFacingErrorMessage(
              reason,
              "Không thể tải tranh chấp. Vui lòng thử lại.",
            ),
          );
        }
      },
    );
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const attachments = useMemo(
    () =>
      (dispute?.comments ?? []).reduce<DisputeAttachment[]>(
        (allAttachments, comment) =>
          allAttachments.concat(comment.attachments ?? []),
        [],
      ),
    [dispute?.comments],
  );
  const {
    attachmentErrors,
    attachmentStates,
    closeViewer,
    openImage,
    selectedIndex,
    viewerImages,
    viewerOpen,
  } = useSecureAttachmentPreview(id, attachments);
  const { loadingAttachmentId, openDocument } =
    useSecureDocumentDownload(id);
  useOverlayScrollLock(viewerOpen, pageAnchorRef);

  if (error) {
    return (
      <Page className="min-h-page w-full min-w-0">
        <ErrorState message={error} onRetry={load} />
      </Page>
    );
  }

  if (!dispute) {
    return (
      <Page className="min-h-page w-full min-w-0">
        <LoadingState />
      </Page>
    );
  }

  return (
    <>
      <Page className="min-h-page w-full min-w-0">
        <span ref={pageAnchorRef} className="hidden" aria-hidden="true" />
        <div className="mb-5 mt-1">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-brand">
            Hỗ trợ sau mua
          </span>
          <Text className="block text-3xl font-semibold leading-tight">
            Thông tin trao đổi.
          </Text>
        </div>

        <Box className={cardClass}>
          <div className="mb-3 flex min-w-0 flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 basis-44">
              <span className="block break-words [overflow-wrap:anywhere] text-lg font-semibold leading-tight">
                {dispute.product?.title ??
                  dispute.orderItem?.productTitle ??
                  "Sản phẩm"}
              </span>
              <span className="mt-0.5 block break-words text-sm leading-tight text-muted">
                Gửi lúc {new Date(dispute.createdAt).toLocaleString("vi-VN")}
              </span>
            </div>
            <StatusBadge
              label={disputeStatusLabel(dispute.status)}
              variant={disputeStatusVariant(dispute.status)}
            />
          </div>
          <Text className="mt-2.5 block whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed text-ink-soft">
            {dispute.description}
          </Text>
        </Box>

        <Box className={cardClass}>
          <Text.Title size="normal">Trao đổi</Text.Title>
          {dispute.comments?.length ? (
            <DisputeConversation
              comments={dispute.comments}
              attachmentStates={attachmentStates}
              attachmentErrors={attachmentErrors}
              documentLoadingId={loadingAttachmentId}
              onOpenImage={openImage}
              onOpenDocument={openDocument}
            />
          ) : (
            <EmptyState
              title="Chưa có trao đổi"
              message="Bộ phận hỗ trợ sẽ cập nhật tại đây."
            />
          )}
        </Box>

        <Button
          variant="secondary"
          fullWidth
          onClick={() => navigate(ROUTES.disputes)}
        >
          Quay lại tranh chấp
        </Button>
      </Page>

      <SecureImageViewer
        images={viewerImages}
        activeIndex={selectedIndex}
        visible={viewerOpen}
        onClose={closeViewer}
      />
    </>
  );
}

export default function DisputeDetailPage() {
  return (
    <ProtectedPage>
      <DisputeDetailContent />
    </ProtectedPage>
  );
}

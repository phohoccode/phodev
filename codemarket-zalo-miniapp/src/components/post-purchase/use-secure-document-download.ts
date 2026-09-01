import { useCallback, useEffect, useRef, useState } from "react";
import { disputesApi, type DisputeAttachment } from "@/services/post-purchase";
import { getUserFacingErrorMessage, isAuthError } from "@/services/api/errors";
import { SNACKBAR_MESSAGES, useAppSnackbar } from "@/components/feedback";
import { isPdfAttachment } from "./attachment-preview";

export function useSecureDocumentDownload(disputeId: string | undefined) {
  const { showError, showSuccess } = useAppSnackbar();
  const [loadingAttachmentId, setLoadingAttachmentId] = useState<string>();
  const controllersRef = useRef(new Map<string, AbortController>());
  const objectUrlsRef = useRef(new Map<string, string>());

  useEffect(() => {
    setLoadingAttachmentId(undefined);

    return () => {
      controllersRef.current.forEach((controller) => controller.abort());
      controllersRef.current.clear();
      objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      objectUrlsRef.current.clear();
    };
  }, [disputeId]);

  const openDocument = useCallback(
    async (attachment: DisputeAttachment) => {
      if (
        !disputeId ||
        !isPdfAttachment(attachment) ||
        controllersRef.current.has(attachment.id)
      ) {
        return;
      }

      const controller = new AbortController();
      controllersRef.current.set(attachment.id, controller);
      setLoadingAttachmentId(attachment.id);

      try {
        const blob = await disputesApi.attachment(disputeId, attachment.id, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;

        const objectUrl = URL.createObjectURL(blob);
        const previousUrl = objectUrlsRef.current.get(attachment.id);
        if (previousUrl) URL.revokeObjectURL(previousUrl);
        objectUrlsRef.current.set(attachment.id, objectUrl);
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = attachment.originalName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        showSuccess(SNACKBAR_MESSAGES.attachmentReady, {
          dedupeKey: `attachment:ready:${attachment.id}`,
        });
      } catch (error: unknown) {
        if (controller.signal.aborted) return;
        if (isAuthError(error)) return;
        showError(
          getUserFacingErrorMessage(error, SNACKBAR_MESSAGES.attachmentError),
          {
            dedupeKey: `attachment:error:${attachment.id}`,
          },
        );
      } finally {
        if (controllersRef.current.get(attachment.id) === controller) {
          controllersRef.current.delete(attachment.id);
          setLoadingAttachmentId((current) =>
            current === attachment.id ? undefined : current,
          );
        }
      }
    },
    [disputeId, showError, showSuccess],
  );

  return { loadingAttachmentId, openDocument };
}

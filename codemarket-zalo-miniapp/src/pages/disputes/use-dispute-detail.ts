import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  disputesApi,
  type Dispute,
  type DisputeAttachment,
} from "@/services/post-purchase";
import { getUserFacingErrorMessage } from "@/services/api/errors";

export function useDisputeDetail(id: string | undefined) {
  const requestVersionRef = useRef(0);
  const commentsRequestVersionRef = useRef(0);
  const [dispute, setDispute] = useState<Dispute>();
  const [error, setError] = useState<string>();
  const [commentsPage, setCommentsPage] = useState(1);
  const [commentsTotalPages, setCommentsTotalPages] = useState(1);
  const [commentsLoading, setCommentsLoading] = useState(false);

  const load = useCallback(() => {
    const requestVersion = ++requestVersionRef.current;
    setDispute(undefined);
    setError(undefined);
    setCommentsPage(1);
    setCommentsTotalPages(1);

    if (!id) return;

    disputesApi.get(id).then(
      (value) => {
        if (requestVersion !== requestVersionRef.current) return;
        setDispute(value);
        setCommentsTotalPages(
          Math.max(
            1,
            Math.ceil((value.commentsTotal ?? value.comments?.length ?? 0) / 20),
          ),
        );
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

  const loadCommentsPage = useCallback(
    async (page: number) => {
      if (!id) return;
      const requestVersion = ++commentsRequestVersionRef.current;
      setCommentsLoading(true);
      setError(undefined);
      try {
        const result = await disputesApi.commentsPage(id, page, 20);
        if (requestVersion !== commentsRequestVersionRef.current) return;
        setDispute((current) =>
          current
            ? { ...current, comments: result.items, commentsTotal: result.total }
            : current,
        );
        setCommentsPage(result.page);
        setCommentsTotalPages(result.totalPages);
      } catch (reason: unknown) {
        if (requestVersion !== commentsRequestVersionRef.current) return;
        setError(
          getUserFacingErrorMessage(
            reason,
            "Không thể tải trao đổi. Vui lòng thử lại.",
          ),
        );
      } finally {
        if (requestVersion === commentsRequestVersionRef.current) {
          setCommentsLoading(false);
        }
      }
    },
    [id],
  );

  useEffect(() => {
    load();
  }, [load]);

  const attachments = useMemo(
    () =>
      (dispute?.comments ?? []).reduce<DisputeAttachment[]>(
        (allAttachments, comment) =>
          allAttachments.concat(comment.attachments ?? []),
        [],
      ),
    [dispute?.comments],
  );

  return {
    attachments,
    commentsLoading,
    commentsPage,
    commentsTotalPages,
    dispute,
    error,
    load,
    loadCommentsPage,
  };
}

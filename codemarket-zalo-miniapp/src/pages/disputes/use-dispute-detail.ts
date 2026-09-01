import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  disputesApi,
  type Dispute,
  type DisputeAttachment,
} from "@/services/post-purchase";
import { getUserFacingErrorMessage } from "@/services/api/errors";

export function useDisputeDetail(id: string | undefined) {
  const requestVersionRef = useRef(0);
  const [dispute, setDispute] = useState<Dispute>();
  const [error, setError] = useState<string>();

  const load = useCallback(() => {
    const requestVersion = ++requestVersionRef.current;
    setDispute(undefined);
    setError(undefined);

    if (!id) return;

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

  return { attachments, dispute, error, load };
}

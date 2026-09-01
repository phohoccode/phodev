import { useCallback, useEffect, useRef, useState } from "react";
import { refundsApi, type RefundSummary } from "@/services/post-purchase";
import { getUserFacingErrorMessage } from "@/services/api/errors";

export function useRefundDetail(id: string | undefined) {
  const requestVersionRef = useRef(0);
  const [refund, setRefund] = useState<RefundSummary>();
  const [error, setError] = useState<string>();

  const load = useCallback(() => {
    const requestVersion = ++requestVersionRef.current;
    setRefund(undefined);
    setError(undefined);
    if (!id) return;
    refundsApi.get(id).then(
      (value) => {
        if (requestVersion === requestVersionRef.current) setRefund(value);
      },
      (reason: unknown) => {
        if (requestVersion === requestVersionRef.current) {
          setError(
            getUserFacingErrorMessage(
              reason,
              "Không thể tải yêu cầu hoàn tiền. Vui lòng thử lại.",
            ),
          );
        }
      },
    );
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  return { error, load, refund };
}

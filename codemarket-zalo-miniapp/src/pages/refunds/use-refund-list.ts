import { useCallback, useEffect, useRef, useState } from "react";
import { refundsApi, type RefundSummary } from "@/services/post-purchase";
import { getUserFacingErrorMessage } from "@/services/api/errors";

const PAGE_SIZE = 20;

export function useRefundList() {
  const requestVersionRef = useRef(0);
  const [items, setItems] = useState<RefundSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(() => {
    const requestVersion = ++requestVersionRef.current;
    setLoading(true);
    setError(undefined);
    refundsApi.list(1, PAGE_SIZE).then(
      (result) => {
        if (requestVersion !== requestVersionRef.current) return;
        setItems(result.items);
        setPage(result.page);
        setHasNext(result.hasNext);
        setLoading(false);
      },
      (reason: unknown) => {
        if (requestVersion !== requestVersionRef.current) return;
        setError(
          getUserFacingErrorMessage(
            reason,
            "Không thể tải yêu cầu hoàn tiền. Vui lòng thử lại.",
          ),
        );
        setLoading(false);
      },
    );
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const loadMore = useCallback(() => {
    if (loadingMore || !hasNext) return;
    const requestVersion = requestVersionRef.current;
    setLoadingMore(true);
    refundsApi
      .list(page + 1, PAGE_SIZE)
      .then(
        (result) => {
          if (requestVersion !== requestVersionRef.current) return;
          setItems((current) => {
            const ids = new Set(current.map((item) => item.id));
            return [
              ...current,
              ...result.items.filter((item) => !ids.has(item.id)),
            ];
          });
          setPage(result.page);
          setHasNext(result.hasNext);
        },
        (reason: unknown) => {
          if (requestVersion !== requestVersionRef.current) return;
          setError(
            getUserFacingErrorMessage(
              reason,
              "Không thể tải thêm yêu cầu hoàn tiền. Vui lòng thử lại.",
            ),
          );
        },
      )
      .finally(() => setLoadingMore(false));
  }, [hasNext, loadingMore, page]);

  return { error, hasNext, items, load, loadMore, loading, loadingMore };
}

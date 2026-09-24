import { useEffect, useState } from "react";
import { Box, Button, Icon, Page, Text, useNavigate } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import { StatusBadge } from "@/components/status-badge";
import { disputesApi, type Dispute } from "@/services/post-purchase";
import { getUserFacingErrorMessage } from "@/services/api/errors";
import { ROUTES } from "@/constants/routes";
import { formatDate } from "@/utils/format";
import { disputeStatusLabel, disputeStatusVariant } from "@/utils/status";

function DisputesContent() {
  const navigate = useNavigate();
  const [items, setItems] = useState<Dispute[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const load = () => {
    setLoading(true);
    setError(undefined);
    disputesApi.list(1, 20).then(
      (result) => {
        setItems(result.items);
        setPage(result.page);
        setHasNext(result.hasNext);
        setLoading(false);
      },
      (reason: unknown) => {
        setError(
          getUserFacingErrorMessage(
            reason,
            "Không thể tải tranh chấp. Vui lòng thử lại.",
          ),
        );
        setLoading(false);
      },
    );
  };
  useEffect(() => {
    load();
  }, []);
  const loadMore = () => {
    if (loadingMore || !hasNext) return;
    setLoadingMore(true);
    disputesApi
      .list(page + 1, 20)
      .then(
        (result) => {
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
          setError(
            getUserFacingErrorMessage(
              reason,
              "Không thể tải thêm tranh chấp. Vui lòng thử lại.",
            ),
          );
        },
      )
      .finally(() => setLoadingMore(false));
  };
  const cardClass =
    "mb-3.5 rounded-mini-lg border border-line bg-surface p-4 shadow-mini-soft";
  const mutedClass =
    "mt-1.5 flex min-w-0 flex-wrap items-center gap-1 text-xs leading-tight text-muted";
  return (
    <Page className="min-h-page w-full min-w-0">
      <div className="mb-5 mt-1">
        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-brand">
          Hỗ trợ sau mua
        </span>
        <Text className="block text-3xl font-semibold leading-tight">
          Theo dõi hỗ trợ.
        </Text>
        <Text className="mt-1.5 block leading-relaxed text-ink-soft">
          Theo dõi quá trình hỗ trợ cho các vấn đề sau mua.
        </Text>
      </div>
      {loading ? (
        <LoadingState variant="list" />
      ) : error ? (
        <ErrorState title="Không thể tải tranh chấp" message={error} onRetry={load} />
      ) : items.length ? (
        <>
          <div className="grid gap-2.5">
            {items.map((item) => (
              <button
                className="flex w-full min-w-0 flex-wrap items-start justify-between gap-3 rounded-mini-md border border-line bg-surface p-4 text-left text-ink shadow-mini-row xs:flex-nowrap xs:items-center"
                type="button"
                key={item.id}
                onClick={() => navigate(ROUTES.disputeDetail(item.id))}
              >
                <Box className="min-w-0 flex-1 basis-full xs:basis-auto">
                  <Text className="block max-w-full truncate text-sm font-semibold leading-tight text-ink-soft">
                    {item.product?.title ??
                      item.orderItem?.productTitle ??
                      "Sản phẩm"}
                  </Text>
                  <Text
                    size="small"
                    className="mt-1 block line-clamp-2 overflow-hidden break-words text-base font-medium leading-tight"
                  >
                    {item.description}
                  </Text>
                  <Text size="small" className={mutedClass}>
                    {formatDate(item.createdAt)}
                  </Text>
                  <div className="mt-3">
                    <StatusBadge
                      label={disputeStatusLabel(item.status)}
                      variant={disputeStatusVariant(item.status)}
                    />
                  </div>
                </Box>
                <span
                  className="ml-auto shrink-0 text-xl text-muted xs:ml-0"
                  aria-hidden="true"
                >
                  <Icon icon="zi-chevron-right" size={18} />
                </span>
              </button>
            ))}
          </div>
          {hasNext ? (
            <Button
              className="mt-3.5"
              fullWidth
              loading={loadingMore}
              onClick={loadMore}
            >
              Tải thêm tranh chấp
            </Button>
          ) : null}
        </>
      ) : (
        <Box className={cardClass}>
          <EmptyState
            title="Chưa có tranh chấp"
            message="Các tranh chấp của bạn sẽ hiển thị tại đây."
          />
        </Box>
      )}
    </Page>
  );
}

export default function DisputesPage() {
  return (
    <ProtectedPage>
      <DisputesContent />
    </ProtectedPage>
  );
}

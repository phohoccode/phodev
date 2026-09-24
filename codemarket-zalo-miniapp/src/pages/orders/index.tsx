import { useEffect, useState } from "react";
import { Box, Button, Icon, Page, Text, useNavigate } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import { StatusBadge } from "@/components/status-badge";
import { purchasesApi, type OrderSummary } from "@/services/post-purchase";
import { getUserFacingErrorMessage } from "@/services/api/errors";
import { formatCurrency, formatDate } from "@/utils/format";
import { ROUTES } from "@/constants/routes";
import { orderStatusLabel, orderStatusVariant } from "@/utils/status";

function OrdersContent() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const load = () => {
    setLoading(true);
    setError(undefined);
    purchasesApi.list(1, 20).then(
      (value) => {
        setOrders(value.items);
        setPage(value.page);
        setHasNext(value.hasNext);
        setLoading(false);
      },
      (reason: unknown) => {
        setError(
          getUserFacingErrorMessage(
            reason,
            "Không thể tải lịch sử mua hàng. Vui lòng thử lại.",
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
    purchasesApi
      .list(page + 1, 20)
      .then(
        (value) => {
          setOrders((current) => {
            const ids = new Set(current.map((order) => order.id));
            return [
              ...current,
              ...value.items.filter((order) => !ids.has(order.id)),
            ];
          });
          setPage(value.page);
          setHasNext(value.hasNext);
        },
        (reason: unknown) => {
          setError(
            getUserFacingErrorMessage(
              reason,
              "Không thể tải thêm đơn hàng. Vui lòng thử lại.",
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
      <div className="mb-4.5 mt-1">
        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-brand">
          Lịch sử mua hàng
        </span>
        <Text className="block text-3xl font-semibold leading-tight">
          Theo dõi đơn hàng
        </Text>
        <Text className="mt-1.5 block leading-relaxed text-ink-soft">
          Truy cập lại sản phẩm đã mua và các hỗ trợ sau mua.
        </Text>
      </div>
      {loading ? (
        <LoadingState variant="list" />
      ) : error ? (
        <ErrorState title="Không thể tải đơn mua" message={error} onRetry={load} />
      ) : orders.length ? (
        <>
          <div className="mb-3.5 flex flex-wrap gap-2">
            <Button
              className="flex-1 basis-32"
              size="small"
              variant="secondary"
              prefixIcon={<Icon icon="zi-clock-1" size={18} />}
              onClick={() => navigate(ROUTES.refunds)}
            >
              Hoàn tiền
            </Button>
            <Button
              className="flex-1 basis-32"
              size="small"
              variant="secondary"
              type="danger"
              prefixIcon={<Icon icon="zi-warning-circle" size={18} />}
              onClick={() => navigate(ROUTES.disputes)}
            >
              Tranh chấp
            </Button>
          </div>
          <div className="grid gap-2.5">
            {orders.map((order) => (
              <button
                type="button"
                className="flex w-full min-w-0 flex-wrap items-start justify-between gap-3 rounded-mini-md border border-line bg-surface p-4 text-left text-ink shadow-mini-row xs:flex-nowrap xs:items-center"
                key={order.id}
                onClick={() => navigate(ROUTES.orderDetail(order.id))}
              >
                <Box className="min-w-0 flex-1 basis-full xs:basis-auto">
                  <Text className="block max-w-full truncate text-sm font-semibold leading-tight text-ink-soft">
                    {order.orderNumber}
                  </Text>
                  <Text
                    size="small"
                    className="mt-1 block line-clamp-2 overflow-hidden break-words text-base font-medium leading-tight"
                  >
                    {order.items[0]?.productTitle ?? "Sản phẩm"}
                    {order.items.length > 1
                      ? ` và ${order.items.length - 1} sản phẩm khác`
                      : ""}
                  </Text>
                  <Text size="small" className={mutedClass}>
                    {formatDate(order.createdAt)}
                  </Text>
                  <div className="mt-3">
                    <StatusBadge
                      label={orderStatusLabel(order.status)}
                      variant={orderStatusVariant(order.status)}
                    />
                  </div>
                </Box>
                <div className="ml-auto flex shrink-0 items-center gap-1 xs:ml-0">
                  <Text className="max-w-full truncate text-base font-semibold leading-tight tabular-nums text-brand-strong">
                    {formatCurrency(order.total)}
                  </Text>
                  <span className="text-xl text-muted" aria-hidden="true">
                    <Icon icon="zi-chevron-right" size={18} />
                  </span>
                </div>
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
              Tải thêm đơn hàng
            </Button>
          ) : null}
        </>
      ) : (
        <Box className={cardClass}>
          <EmptyState
            title="Chưa có đơn mua"
            message="Đơn hàng của bạn sẽ hiển thị tại đây."
          />
          <Button fullWidth onClick={() => navigate(ROUTES.products)}>
            Khám phá sản phẩm
          </Button>
        </Box>
      )}
    </Page>
  );
}

export default function OrdersPage() {
  return (
    <ProtectedPage>
      <OrdersContent />
    </ProtectedPage>
  );
}

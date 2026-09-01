import { useEffect, useState } from "react";
import { Box, Button, Icon, Page, Text, useNavigate, useParams } from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import { PurchaseActions } from "@/components/post-purchase/purchase-actions";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback";
import { ProductImage } from "@/components/marketplace";
import { StatusBadge } from "@/components/status-badge";
import { purchasesApi, type OrderSummary } from "@/services/post-purchase";
import { getUserFacingErrorMessage } from "@/services/api/errors";
import { formatCurrency, formatDateTime } from "@/utils/format";
import { ROUTES } from "@/constants/routes";
import { orderStatusLabel, orderStatusVariant } from "@/utils/status";

function dateLabel(value?: string | null) {
  return formatDateTime(value);
}

function OrderDetailContent() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [order, setOrder] = useState<OrderSummary>();
  const [loading, setLoading] = useState(true);
  const [resumingPayment, setResumingPayment] = useState(false);
  const [error, setError] = useState<string>();

  const load = () => {
    if (!id) return;
    setLoading(true);
    setError(undefined);
    purchasesApi.get(id).then(
      (value) => {
        setOrder(value);
        setLoading(false);
      },
      (reason: unknown) => {
        setError(
          getUserFacingErrorMessage(
            reason,
            "Không thể tải đơn hàng. Vui lòng thử lại.",
          ),
        );
        setLoading(false);
      },
    );
  };

  useEffect(() => {
    load();
  }, [id]);

  const cardClass =
    "mb-3.5 rounded-mini-lg border border-line bg-surface p-4 shadow-mini-soft";
  const mutedClass =
    "mt-1.5 flex min-w-0 flex-wrap items-center gap-1 text-xs leading-tight text-muted";

  if (loading) {
    return (
      <Page className="min-h-page w-full min-w-0">
        <LoadingState />
      </Page>
    );
  }
  if (error) {
    return (
      <Page className="min-h-page w-full min-w-0">
        <ErrorState message={error} onRetry={load} />
      </Page>
    );
  }
  if (!order) {
    return (
      <Page className="min-h-page w-full min-w-0">
        <EmptyState title="Không tìm thấy đơn hàng" />
      </Page>
    );
  }

  const activePayosPayment = order.payments.find(
    (payment) =>
      payment.method === "payos" &&
      payment.status === "pending" &&
      payment.checkoutUrl &&
      !payment.isExpired &&
      !["CANCELLED", "EXPIRED", "FAILED"].includes(
        payment.providerStatus?.toUpperCase() ?? "",
      ),
  );
  const latestPayosPayment =
    activePayosPayment ??
    order.payments.find((payment) => payment.method === "payos");
  const paymentExpired = Boolean(
    latestPayosPayment?.isExpired ||
      latestPayosPayment?.providerStatus === "EXPIRED",
  );
  const canResumePayment =
    order.status === "pending" && order.paymentAction !== "NONE";
  const paymentActionLabel =
    order.paymentAction === "RESUME" ? "Tiếp tục thanh toán" : "Thanh toán lại";
  const paymentExpiry =
    order.paymentAction === "RESUME"
      ? order.paymentExpiresAt
      : paymentExpired
        ? latestPayosPayment?.expiredAt
        : undefined;

  return (
    <Page className="min-h-page w-full min-w-0">
      <Box className={cardClass}>
        <Text.Title size="large" className="break-words">
          Đơn hàng {order.orderNumber}
        </Text.Title>
        <Text size="small" className={mutedClass}>
          Tạo lúc {dateLabel(order.createdAt)}
          {order.paidAt ? ` · Thanh toán lúc ${dateLabel(order.paidAt)}` : ""}
        </Text>
        <div className="mt-3">
          <StatusBadge
            label={orderStatusLabel(order.status)}
            variant={orderStatusVariant(order.status)}
          />
        </div>
      </Box>

      {order.items.map((item) => (
        <Box className={cardClass} key={item.id}>
          <div className="flex min-w-0 items-center gap-2.5">
            <ProductImage
              className="h-12.5 w-14 shrink-0 rounded-lg object-cover"
              src={undefined}
              alt={item.productTitle}
            />
            <div className="min-w-0 flex-1">
              <Text.Title size="normal" className="break-words">
                {item.productTitle}
              </Text.Title>
              <Text size="small" className={mutedClass}>
                {item.quantity} sản phẩm · Đơn giá {formatCurrency(item.unitPrice)}
              </Text>
            </div>
          </div>
          {item.discountAmount ? (
            <Text size="small" className={mutedClass}>
              Đã giảm {formatCurrency(item.discountAmount)}
            </Text>
          ) : null}
          {item.seller?.shopName ? (
            <Text size="small" className={mutedClass}>
              Người bán: {item.seller.shopName}
            </Text>
          ) : null}
          <PurchaseActions
            orderId={order.id}
            orderItemId={item.id}
            productId={item.productId}
            productTitle={item.productTitle}
            paid={order.status === "paid"}
            refund={item.refund}
          />
        </Box>
      ))}

      <Box className={`${cardClass} grid gap-2.5`}>
        <Text className="flex min-w-0 items-baseline justify-between gap-3">
          Tạm tính
          <strong className="ml-auto shrink-0 whitespace-nowrap tabular-nums">
            {formatCurrency(order.subtotal)}
          </strong>
        </Text>
        <Text className="flex min-w-0 items-baseline justify-between gap-3">
          Giảm giá
          <strong className="ml-auto shrink-0 whitespace-nowrap tabular-nums">
            {order.discountTotal > 0
              ? `-${formatCurrency(order.discountTotal)}`
              : formatCurrency(0)}
          </strong>
        </Text>
        <Text className="flex min-w-0 items-baseline justify-between gap-3 border-t border-line pt-3 text-mini-total font-bold">
          Tổng cộng
          <strong className="ml-auto shrink-0 whitespace-nowrap tabular-nums">
            {formatCurrency(order.total)}
          </strong>
        </Text>
      </Box>

      {canResumePayment ? (
        <Box className={`${cardClass} grid gap-2.5 bg-warning-soft`}>
          <Text.Title size="normal">
            {paymentExpired
              ? "Phiên thanh toán đã hết hạn"
              : "Đơn hàng chưa được thanh toán"}
          </Text.Title>
          <Text className="leading-relaxed text-ink-soft">
            {paymentExpired
              ? "Tạo một phiên thanh toán mới để hoàn tất đúng đơn hàng này."
              : "Hoàn tất thanh toán để nhận quyền truy cập sản phẩm."}
          </Text>
          {paymentExpiry ? (
            <Text size="small" className="text-muted">
              Hạn thanh toán: {dateLabel(paymentExpiry)}
            </Text>
          ) : null}
          <Button
            fullWidth
            loading={resumingPayment}
            disabled={resumingPayment}
            suffixIcon={
              resumingPayment ? undefined : <Icon icon="zi-chevron-right" size={18} />
            }
            onClick={() => {
              setResumingPayment(true);
              navigate(
                `${ROUTES.checkout}?orderId=${encodeURIComponent(order.id)}`,
              );
            }}
          >
            {resumingPayment ? "Đang mở thanh toán..." : paymentActionLabel}
          </Button>
        </Box>
      ) : null}

      {order.status === "pending" && order.paymentAction === "NONE" ? (
        <Box className={`${cardClass} bg-surface-muted`}>
          <Text className="leading-relaxed text-ink-soft">
            Đơn hàng này không còn đủ điều kiện thanh toán lại. Vui lòng tạo
            một đơn hàng mới nếu bạn vẫn muốn mua sản phẩm.
          </Text>
        </Box>
      ) : null}

      <Button
        variant="secondary"
        fullWidth
        onClick={() => navigate(ROUTES.orders)}
      >
        Quay lại đơn mua
      </Button>
    </Page>
  );
}

export default function OrderDetailPage() {
  return (
    <ProtectedPage>
      <OrderDetailContent />
    </ProtectedPage>
  );
}

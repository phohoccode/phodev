import {
  Box,
  Button,
  Icon,
  Input,
  Page,
  Text,
  useLocation,
  useNavigate,
} from "zmp-ui";
import { ProtectedPage } from "@/components/auth/protected-page";
import {
  ConfirmModal,
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/feedback";
import { PaymentQr } from "@/components/checkout/payment-qr";
import { ProductImage } from "@/components/marketplace";
import { StatusBadge } from "@/components/status-badge";
import { formatCurrency } from "@/utils/format";
import { ROUTES } from "@/constants/routes";
import { useCheckout } from "./use-checkout";
import { paymentStatusLabel, paymentStatusVariant } from "./status";

function PaymentDetailRow({
  label,
  value,
  copyable = false,
  onCopy,
}: {
  label: string;
  value?: string;
  copyable?: boolean;
  onCopy?: (value: string) => void;
}) {
  if (!value) return null;
  return (
    <div className="flex min-w-0 items-start justify-between gap-3 border-b border-line py-2.5 last:border-0 last:pb-0">
      <Text size="small" className="shrink-0 text-muted">
        {label}
      </Text>
      <div className="flex min-w-0 items-start justify-end gap-2 text-right">
        <Text className="min-w-0 break-words [overflow-wrap:anywhere] font-medium">
          {value}
        </Text>
        {copyable && onCopy ? (
          <Button
            size="small"
            variant="tertiary"
            icon={<Icon icon="zi-copy" size={18} />}
            className="mt-0.5 shrink-0 text-brand"
            aria-label={`Sao chép ${label.toLowerCase()}`}
            onClick={() => void onCopy(value)}
          />
        ) : null}
      </div>
    </div>
  );
}

function CheckoutContent() {
  const location = useLocation();
  const navigate = useNavigate();
  const orderId = new URLSearchParams(
    location.search ?? window.location.search,
  ).get("orderId");
  const {
    amount,
    applyCoupon,
    bank,
    cancelConfirmVisible,
    cancelPayment,
    canceling,
    cart,
    checkPayment,
    checking,
    copyPaymentValue,
    couponCode,
    couponPending,
    couponValidationErrors,
    createPayment,
    creating,
    currentPayment,
    currentPaymentStatus,
    description,
    effectiveProviderStatus,
    error,
    isPaymentEnded,
    load,
    loading,
    openPaymentPage,
    payment,
    removeCoupon,
    setCancelConfirmVisible,
    showQr,
    status,
    updateCouponCode,
  } = useCheckout(orderId);
  const cardClass =
    "mb-3.5 rounded-mini-lg border border-line bg-surface p-4 shadow-mini-soft";
  const mutedClass =
    "mt-1.5 flex min-w-0 flex-wrap items-center gap-1 text-xs leading-tight text-muted";
  const errorClass =
    "mt-3 block break-words text-sm leading-normal text-danger";
  const summaryClass = `${cardClass} grid gap-2.5`;

  if (loading)
    return (
      <Page className="min-h-page w-full min-w-0">
        <LoadingState label="Đang kiểm tra trạng thái thanh toán..." />
      </Page>
    );
  if (error && (!cart || Boolean(orderId && !status)))
    return (
      <Page className="min-h-page w-full min-w-0">
        <ErrorState title="Không thể tải thanh toán" message={error} onRetry={load} />
      </Page>
    );
  if (status?.status === "paid")
    return (
      <Page className="min-h-page w-full min-w-0">
        <Box className={`${cardClass} flex flex-col gap-3 pt-7 text-center`}>
          <Text.Title size="large">Đã thanh toán</Text.Title>
          <Text>Đơn hàng {status.orderNumber} đã được xác nhận.</Text>
          <Button
            fullWidth
            suffixIcon={<Icon icon="zi-chevron-right" size={18} />}
            onClick={() => navigate(`${ROUTES.orders}/${status.orderId}`)}
          >
            Xem đơn hàng
          </Button>
        </Box>
      </Page>
    );
  if (status?.status === "cancelled")
    return (
      <Page className="min-h-page w-full min-w-0">
        <Box className={`${cardClass} flex flex-col gap-3 pt-7 text-center`}>
          <Text.Title size="large">Thanh toán đã bị hủy</Text.Title>
          <Text>Đơn hàng {status.orderNumber} chưa được thanh toán.</Text>
          <Button
            variant="secondary"
            fullWidth
            onClick={() => navigate(ROUTES.orders)}
          >
            Quay lại đơn mua
          </Button>
        </Box>
      </Page>
    );
  if (status?.status === "refunded")
    return (
      <Page className="min-h-page w-full min-w-0">
        <Box className={`${cardClass} flex flex-col gap-3 pt-7 text-center`}>
          <Text.Title size="large">Đơn hàng đã hoàn tiền</Text.Title>
          <Text>Đơn hàng này không còn cần thanh toán.</Text>
          <Button
            variant="secondary"
            fullWidth
            onClick={() => navigate(ROUTES.orders)}
          >
            Quay lại đơn mua
          </Button>
        </Box>
      </Page>
    );

  if (payment && status) {
    const bankDetails = currentPayment?.bank ?? bank;
    return (
      <Page className="min-h-page w-full min-w-0">
        <div className="mb-5 mt-1">
          <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-brand">
            Thanh toán
          </span>
          <Text className="block text-3xl font-semibold leading-tight">
            Hoàn tất đơn hàng.
          </Text>
          <Text className="mt-1.5 block leading-relaxed text-ink-soft">
            Đơn hàng {payment.orderNumber}. Vui lòng chuyển đúng số tiền và nội
            dung.
          </Text>
        </div>
        <Box className={`${cardClass} flex flex-col gap-3`}>
          <div className="flex min-w-0 items-center gap-3 rounded-xl bg-warning-soft p-3.5">
            <span className="inline-flex h-9.5 w-9.5 shrink-0 items-center justify-center rounded-xl bg-[#ffe8b1] text-warning">
              <Icon icon={isPaymentEnded ? "zi-info-circle" : "zi-clock-1"} />
            </span>
            <div className="min-w-0 flex-1">
              <Text.Title size="normal">
                {paymentStatusLabel(
                  status.status,
                  currentPaymentStatus,
                  effectiveProviderStatus,
                )}
              </Text.Title>
              <Text size="small" className={mutedClass}>
                Đơn hàng {payment.orderNumber}
              </Text>
            </div>
            <StatusBadge
              label={paymentStatusLabel(
                status.status,
                currentPaymentStatus,
                effectiveProviderStatus,
              )}
              variant={paymentStatusVariant(
                status.status,
                currentPaymentStatus,
                effectiveProviderStatus,
              )}
            />
          </div>
          {showQr ? (
            <>
              <PaymentQr
                payload={currentPayment?.qrCode ?? ""}
                label={`Mã VietQR thanh toán đơn hàng ${payment.orderNumber}`}
              />
              <Text className="text-center text-sm leading-relaxed text-muted">
                Quét mã VietQR bằng ứng dụng ngân hàng để thanh toán.
              </Text>
            </>
          ) : !isPaymentEnded ? (
            <Text className="rounded-xl bg-surface-muted p-3.5 text-sm leading-relaxed text-ink-soft">
              Không thể hiển thị mã QR lúc này. Bạn vẫn có thể mở trang payOS để
              thanh toán.
            </Text>
          ) : (
            <Text className="rounded-xl bg-surface-muted p-3.5 text-sm leading-relaxed text-ink-soft">
              {effectiveProviderStatus === "EXPIRED"
                ? "Mã thanh toán đã hết hạn. Bạn có thể thanh toán lại hoặc hủy đơn hàng."
                : status.paymentAction === "NONE"
                  ? "Đơn hàng này không còn đủ điều kiện để thanh toán lại. Bạn có thể hủy đơn hàng."
                  : "Phiên thanh toán này đã kết thúc. Bạn có thể thanh toán lại hoặc hủy đơn hàng."}
            </Text>
          )}
          <div className="rounded-xl bg-surface-muted px-3.5 py-1">
            <PaymentDetailRow label="Số tiền" value={formatCurrency(amount)} />
            <PaymentDetailRow
              label="Nội dung chuyển khoản"
              value={description}
              copyable
              onCopy={copyPaymentValue}
            />
            <PaymentDetailRow label="Mã ngân hàng" value={bankDetails?.bin} />
            <PaymentDetailRow
              label="Số tài khoản"
              value={bankDetails?.accountNumber}
              copyable
              onCopy={copyPaymentValue}
            />
            <PaymentDetailRow
              label="Chủ tài khoản"
              value={bankDetails?.accountName}
            />
            <PaymentDetailRow
              label="Hạn thanh toán"
              value={
                currentPayment?.expiredAt
                  ? new Date(currentPayment.expiredAt).toLocaleString("vi-VN")
                  : undefined
              }
            />
          </div>
          {!isPaymentEnded ? (
            <Button
              fullWidth
              loading={checking}
              prefixIcon={
                checking ? undefined : <Icon icon="zi-retry" size={18} />
              }
              onClick={() => void checkPayment()}
            >
              {checking ? "Đang kiểm tra..." : "Kiểm tra thanh toán"}
            </Button>
          ) : null}
          {!isPaymentEnded && currentPayment?.checkoutUrl ? (
            <Button
              variant="secondary"
              fullWidth
              prefixIcon={<Icon icon="zi-link" size={18} />}
              onClick={() => void openPaymentPage()}
            >
              Mở trang payOS
            </Button>
          ) : null}
          {status.status === "pending" &&
          status.paymentAction === "RETRY" &&
          isPaymentEnded ? (
            <Button
              fullWidth
              loading={creating}
              disabled={creating}
              prefixIcon={
                creating ? undefined : <Icon icon="zi-retry" size={18} />
              }
              onClick={() => void createPayment()}
            >
              {creating ? "Đang tạo phiên mới..." : "Thanh toán lại"}
            </Button>
          ) : null}
          {status.status === "pending" ? (
            <Button
              variant="tertiary"
              fullWidth
              type="danger"
              disabled={canceling}
              onClick={() => setCancelConfirmVisible(true)}
            >
              {isPaymentEnded ? "Hủy đơn hàng" : "Hủy thanh toán"}
            </Button>
          ) : null}
          {error ? <Text className={errorClass}>{error}</Text> : null}
        </Box>
        <ConfirmModal
          visible={cancelConfirmVisible}
          title={isPaymentEnded ? "Hủy đơn hàng?" : "Hủy thanh toán?"}
          description="Đơn hàng sẽ được hủy và mã thanh toán hiện tại không còn sử dụng được."
          cancelText="Giữ lại"
          confirmText="Hủy thanh toán"
          tone="danger"
          loading={canceling}
          error={cancelConfirmVisible ? error : undefined}
          onCancel={() => setCancelConfirmVisible(false)}
          onConfirm={() => void cancelPayment()}
        />
      </Page>
    );
  }

  if (
    orderId &&
    status?.status === "pending" &&
    status.paymentAction === "RETRY" &&
    !payment
  )
    return (
      <Page className="min-h-page w-full min-w-0">
        <Box className={`${cardClass} flex flex-col gap-3 pt-7 text-center`}>
          <Text.Title size="large">
            Chưa có phiên thanh toán đang hoạt động
          </Text.Title>
          <Text>
            Phiên thanh toán trước đó không còn khả dụng. Bạn có thể tạo lại
            phiên thanh toán cho đúng đơn hàng này.
          </Text>
          <Button
            fullWidth
            loading={creating}
            disabled={creating}
            prefixIcon={
              creating ? undefined : <Icon icon="zi-retry" size={18} />
            }
            onClick={() => void createPayment()}
          >
            {creating ? "Đang tạo phiên mới..." : "Thanh toán lại"}
          </Button>
          <Button
            variant="secondary"
            fullWidth
            onClick={() => navigate(ROUTES.orders)}
          >
            Quay lại đơn mua
          </Button>
        </Box>
      </Page>
    );
  if (orderId && status && !payment)
    return (
      <Page className="min-h-page w-full min-w-0">
        <Box className={`${cardClass} flex flex-col gap-3 pt-7 text-center`}>
          <Text.Title size="large">
            {status.paymentAction === "NONE"
              ? "Đơn hàng không thể thanh toán"
              : "Chưa có phiên thanh toán đang hoạt động"}
          </Text.Title>
          <Text>
            {status.paymentAction === "NONE"
              ? "Đơn hàng này không còn đủ điều kiện để tạo phiên thanh toán."
              : "Phiên thanh toán trước đó không còn khả dụng. Bạn có thể tạo lại phiên thanh toán cho đúng đơn hàng này."}
          </Text>
          <Button
            variant="secondary"
            fullWidth
            onClick={() => navigate(ROUTES.orders)}
          >
            Quay lại đơn mua
          </Button>
        </Box>
      </Page>
    );

  return (
    <Page className="min-h-page w-full min-w-0">
      <div className="mb-5 mt-1">
        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-brand">
          Đơn hàng
        </span>
        <Text className="block text-3xl font-semibold leading-tight">
          Kiểm tra lại đơn hàng.
        </Text>
        <Text className="mt-1.5 block leading-relaxed text-ink-soft">
          Kiểm tra lại sản phẩm và hoàn tất đơn hàng của bạn.
        </Text>
      </div>
      {error ? <Text className={errorClass}>{error}</Text> : null}
      <Box className={cardClass}>
        <div className="mb-3 flex min-w-0 flex-wrap items-start justify-between gap-3">
          <span className="block break-words text-lg font-semibold leading-tight">
            Sản phẩm
          </span>
          <span className="block break-words text-sm leading-tight text-muted">
            {cart?.items.length ?? 0} sản phẩm
          </span>
        </div>
        {cart?.items.length ? (
          cart.items.map((item) => (
            <div
              className="border-b border-line py-3 first:pt-0 last:border-0 last:pb-0"
              key={item.id}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <ProductImage
                  className="h-12.5 w-14 shrink-0 rounded-lg object-cover"
                  src={item.product.thumbnailUrl}
                  alt={item.product.title}
                />
                <div className="min-w-0 flex-1">
                  <Text className="block overflow-hidden break-words text-base font-semibold leading-tight">
                    {item.product.title}
                  </Text>
                  <Text size="small" className={mutedClass}>
                    {formatCurrency(item.lineTotal)}
                  </Text>
                </div>
              </div>
              {item.coupon ? (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Text
                    size="small"
                    className="min-w-0 flex-1 basis-36 break-words"
                  >
                    Mã {item.coupon.code} · giảm{" "}
                    {formatCurrency(item.discountAmount)}
                  </Text>
                  <Button
                    className="shrink-0"
                    size="small"
                    variant="tertiary"
                    prefixIcon={
                      couponPending[item.id] ? undefined : (
                        <Icon icon="zi-close" size={18} />
                      )
                    }
                    loading={Boolean(couponPending[item.id])}
                    disabled={Boolean(couponPending[item.id])}
                    onClick={() => void removeCoupon(item.id)}
                  >
                    Bỏ mã
                  </Button>
                </div>
              ) : (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Input
                    className="min-w-0 flex-1 basis-36"
                    placeholder="Nhập mã giảm giá"
                    value={couponCode[item.id] ?? ""}
                    status={
                      couponValidationErrors[item.id] ? "error" : undefined
                    }
                    errorText={couponValidationErrors[item.id]}
                    aria-invalid={Boolean(couponValidationErrors[item.id])}
                    aria-describedby={
                      couponValidationErrors[item.id]
                        ? `coupon-error-${item.id}`
                        : undefined
                    }
                    onChange={(event) =>
                      updateCouponCode(item.id, event.target.value)
                    }
                  />
                  {couponValidationErrors[item.id] ? (
                    <span id={`coupon-error-${item.id}`} className="sr-only">
                      {couponValidationErrors[item.id]}
                    </span>
                  ) : null}
                  <Button
                    className="shrink-0"
                    prefixIcon={
                      couponPending[item.id] ? undefined : (
                        <Icon icon="zi-check" size={18} />
                      )
                    }
                    loading={Boolean(couponPending[item.id])}
                    disabled={Boolean(couponPending[item.id])}
                    onClick={() => void applyCoupon(item.id)}
                  >
                    Áp dụng
                  </Button>
                </div>
              )}
              {item.couponError ? (
                <Text
                  size="small"
                  className="mt-1 block break-words text-sm leading-tight text-danger"
                >
                  Mã giảm giá không còn hợp lệ.
                </Text>
              ) : null}
            </div>
          ))
        ) : (
          <EmptyState
            title="Giỏ hàng đang trống"
            message="Hãy thêm sản phẩm trước khi thanh toán."
          />
        )}
      </Box>
      {cart?.items.length ? (
        <Box className={summaryClass}>
          <Text className="flex min-w-0 items-baseline justify-between gap-3">
            Tạm tính{" "}
            <strong className="ml-auto shrink-0 whitespace-nowrap tabular-nums">
              {formatCurrency(cart.subtotal)}
            </strong>
          </Text>
          <Text className="flex min-w-0 items-baseline justify-between gap-3">
            Giảm giá{" "}
            <strong className="ml-auto shrink-0 whitespace-nowrap tabular-nums">
              {cart.discountTotal > 0
                ? `-${formatCurrency(cart.discountTotal)}`
                : formatCurrency(0)}
            </strong>
          </Text>
          <Text className="flex min-w-0 items-baseline justify-between gap-3 border-t border-line pt-3 text-mini-total font-bold">
            Tổng cộng{" "}
            <strong className="ml-auto shrink-0 whitespace-nowrap tabular-nums">
              {formatCurrency(cart.total)}
            </strong>
          </Text>
          <Button
            fullWidth
            loading={creating}
            onClick={() => void createPayment()}
          >
            Tiếp tục thanh toán
          </Button>
        </Box>
      ) : (
        <Button fullWidth onClick={() => navigate(ROUTES.products)}>
          Khám phá sản phẩm
        </Button>
      )}
    </Page>
  );
}

export default function CheckoutPage() {
  return (
    <ProtectedPage>
      <CheckoutContent />
    </ProtectedPage>
  );
}

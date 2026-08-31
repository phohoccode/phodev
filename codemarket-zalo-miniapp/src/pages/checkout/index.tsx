import { useEffect, useRef, useState, useSyncExternalStore } from "react";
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
import { EmptyState, ErrorState, LoadingState, SNACKBAR_MESSAGES, useAppSnackbar } from "@/components/feedback";
import { ProductImage } from "@/components/marketplace";
import { StatusBadge } from "@/components/status-badge";
import {
  checkoutApi,
  clearAttempt,
  getAttempt,
  openPayosCheckout,
  rotateAttempt,
  updateAttempt,
  type CheckoutAttempt,
  type OrderPaymentStatus,
  type PayosPaymentResponse,
} from "@/services/checkout";
import {
  getCachedCart,
  refreshCart,
  setCachedCart,
  subscribeCart,
} from "@/services/cart";
import { formatCurrency } from "@/utils/format";
import { ApiError, userFacingErrorMessage } from "@/services/api/errors";
import { ROUTES } from "@/constants/routes";

const statusLabel = (value: string): string =>
  ({
    pending: "Đang chờ thanh toán",
    paid: "Đã thanh toán",
    cancelled: "Đã hủy",
    refunded: "Đã hoàn tiền",
    success: "Đã thanh toán",
    failed: "Thất bại",
  })[value] ?? "Chưa xác định";
const couponMessage = (error: unknown): string =>
  error instanceof ApiError && error.code
    ? ({
        COUPON_INVALID: "Mã giảm giá không hợp lệ hoặc không còn khả dụng.",
        COUPON_EXPIRED: "Mã giảm giá đã hết hạn.",
        COUPON_MIN_ORDER: "Đơn hàng chưa đạt giá trị tối thiểu.",
        COUPON_LIMIT_REACHED: "Mã giảm giá đã hết lượt sử dụng.",
      }[error.code] ?? "Mã giảm giá không hợp lệ hoặc không còn khả dụng.")
    : "Mã giảm giá không hợp lệ hoặc không còn khả dụng.";
const couponValidationCodes = new Set([
  "COUPON_INVALID",
  "COUPON_EXPIRED",
  "COUPON_MIN_ORDER",
  "COUPON_LIMIT_REACHED",
]);

function CheckoutContent() {
  const location = useLocation();
  const navigate = useNavigate();
  const { showSuccess, showError } = useAppSnackbar();
  const orderId = new URLSearchParams(
    location.search ?? window.location.search,
  ).get("orderId");
  const cart = useSyncExternalStore(
    subscribeCart,
    getCachedCart,
    getCachedCart,
  );
  const [loading, setLoading] = useState(!cart);
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState<CheckoutAttempt>();
  const [payment, setPayment] = useState<PayosPaymentResponse>();
  const [status, setStatus] = useState<OrderPaymentStatus>();
  const [creating, setCreating] = useState(false);
  const [couponCode, setCouponCode] = useState<Record<string, string>>({});
  const [couponPending, setCouponPending] = useState<string>();
  const [couponError, setCouponError] = useState<string>();
  const pollingErrorShown = useRef(false);
  const load = () => {
    setLoading(true);
    setError(undefined);
    refreshCart().then(
      (nextCart) => {
        setAttempt(getAttempt(nextCart));
        setLoading(false);
        if (orderId)
          checkoutApi
            .getOrderStatus(orderId)
            .then(setStatus, (reason: unknown) =>
              setError(userFacingErrorMessage(reason)),
            );
      },
      (reason: unknown) => {
        setError(userFacingErrorMessage(reason));
        setLoading(false);
      },
    );
  };
  useEffect(() => {
    load();
  }, [orderId]);
  useEffect(() => {
    if (!payment?.orderId || status?.status === "paid") return;
    let active = true;
    let attempts = 0;
    const timer = globalThis.setInterval(() => {
      attempts += 1;
      checkoutApi.getOrderStatus(payment.orderId).then(
        (next) => {
          if (active) {
            pollingErrorShown.current = false;
            setStatus(next);
          }
        },
        () => {
          if (active && !pollingErrorShown.current) {
            pollingErrorShown.current = true;
            showError(SNACKBAR_MESSAGES.paymentStatusError, {
              dedupeKey: `payment:polling-error:${payment.orderId}`,
              dedupeWindowMs: 15_000,
            });
          }
        },
      );
      if (attempts >= 24) globalThis.clearInterval(timer);
    }, 5000);
    return () => {
      active = false;
      globalThis.clearInterval(timer);
    };
  }, [payment?.orderId, showError, status?.status]);
  useEffect(() => {
    if (status?.status === "paid") {
      clearAttempt();
      refreshCart().catch((reason: unknown) =>
        setError(userFacingErrorMessage(reason)),
      );
    }
  }, [status?.status]);
  const applyCoupon = (itemId: string) => {
    const code = couponCode[itemId]?.trim();
    if (!code || couponPending) return;
    setCouponPending(itemId);
    setCouponError(undefined);
    checkoutApi
      .applyCoupon(itemId, code)
      .then(
        (next) => {
          setCachedCart(next);
          setAttempt(rotateAttempt(next));
          setCouponCode((current) => ({ ...current, [itemId]: "" }));
          showSuccess(SNACKBAR_MESSAGES.couponApplied);
        },
        (reason: unknown) => {
          if (reason instanceof ApiError && reason.code && couponValidationCodes.has(reason.code)) {
            setCouponError(couponMessage(reason));
          } else {
            showError(SNACKBAR_MESSAGES.couponApplyError);
          }
        },
      )
      .then(() => setCouponPending(undefined));
  };
  const removeCoupon = (itemId: string) => {
    if (couponPending) return;
    setCouponPending(itemId);
    setCouponError(undefined);
    checkoutApi
      .removeCoupon(itemId)
      .then(
        (next) => {
          setCachedCart(next);
          setAttempt(rotateAttempt(next));
          showSuccess(SNACKBAR_MESSAGES.couponRemoved);
        },
        () => showError(SNACKBAR_MESSAGES.couponRemoveError),
      )
      .then(() => setCouponPending(undefined));
  };
  const createPayment = async () => {
    if (!cart || !cart.items.length || creating) return;
    setCreating(true);
    setError(undefined);
    const currentAttempt = attempt ?? getAttempt(cart);
    setAttempt(currentAttempt);
    try {
      const order = await checkoutApi.createOrder(currentAttempt.key);
      const nextAttempt = updateAttempt(currentAttempt, { orderId: order.id });
      setAttempt(nextAttempt);
      const result = await checkoutApi.createPayos(order.id);
      setPayment(result);
      setStatus({
        orderId: result.orderId,
        orderNumber: result.orderNumber,
        status: result.status,
        total: result.payment?.amount ?? cart.total,
        payment: result.payment,
      });
      if (result.payment?.checkoutUrl) {
        try {
          await openPayosCheckout(result.payment.checkoutUrl);
        } catch {
          showError(SNACKBAR_MESSAGES.paymentOpenError);
        }
      }
    } catch {
      showError(SNACKBAR_MESSAGES.paymentCreateError);
    } finally {
      setCreating(false);
    }
  };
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
        <LoadingState label="Đang kiểm tra giỏ hàng..." />
      </Page>
    );
  if (error && !cart)
    return (
      <Page className="min-h-page w-full min-w-0">
        <ErrorState message={error} onRetry={load} />
      </Page>
    );
  if (status?.status === "paid")
    return (
      <Page className="min-h-page w-full min-w-0">
        <Box className={`${cardClass} flex flex-col gap-3 pt-7 text-center`}>
          <Text.Title size="large">Thanh toán thành công</Text.Title>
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
  if (payment && status)
    return (
      <Page className="min-h-page w-full min-w-0">
        <Box className={`${cardClass} flex flex-col gap-3`}>
          <div className="flex min-w-0 items-center gap-3 rounded-xl bg-warning-soft p-3.5">
            <span className="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl bg-[#ffe8b1] text-warning">
              <Icon icon="zi-clock-1" />
            </span>
            <div className="min-w-0 flex-1">
              <Text.Title size="normal">Hoàn tất thanh toán</Text.Title>
              <Text size="small" className={mutedClass}>
                Đơn hàng {payment.orderNumber}
              </Text>
            </div>
          </div>
          <Text className="block truncate text-[22px] font-bold leading-tight tabular-nums text-brand-strong">
            {formatCurrency(payment.payment?.amount ?? status.total)}
          </Text>
          <StatusBadge
            label={statusLabel(status.payment?.status ?? status.status)}
            variant="warning"
          />
          {payment.payment?.checkoutUrl ? (
            <Button
              fullWidth
              onClick={() =>
                void openPayosCheckout(payment.payment?.checkoutUrl ?? "")
              }
            >
              Mở trang thanh toán
            </Button>
          ) : null}
          <Button
            variant="secondary"
            fullWidth
            prefixIcon={<Icon icon="zi-retry" size={18} />}
            onClick={() => {
              checkoutApi
                .getOrderStatus(payment.orderId)
                .then(setStatus, () =>
                  showError(SNACKBAR_MESSAGES.paymentStatusError),
                );
            }}
          >
            Kiểm tra trạng thái
          </Button>
          {error ? (
            <Text className="break-words text-sm leading-normal text-danger">
              {error}
            </Text>
          ) : null}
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
                  className="h-[50px] w-14 shrink-0 rounded-lg object-cover"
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
                      couponPending === item.id ? undefined : (
                        <Icon icon="zi-close" size={18} />
                      )
                    }
                    loading={couponPending === item.id}
                    onClick={() => removeCoupon(item.id)}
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
                    onChange={(event) =>
                      setCouponCode((current) => ({
                        ...current,
                        [item.id]: event.target.value,
                      }))
                    }
                  />
                  <Button
                    className="shrink-0"
                    size="small"
                    prefixIcon={
                      couponPending === item.id ? undefined : (
                        <Icon icon="zi-check" size={18} />
                      )
                    }
                    loading={couponPending === item.id}
                    onClick={() => applyCoupon(item.id)}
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
              -{formatCurrency(cart.discountTotal)}
            </strong>
          </Text>
          <Text className="flex min-w-0 items-baseline justify-between gap-3 border-t border-line pt-3 text-[17px] font-bold">
            Tổng cộng{" "}
            <strong className="ml-auto shrink-0 whitespace-nowrap tabular-nums">
              {formatCurrency(cart.total)}
            </strong>
          </Text>
          <Button fullWidth loading={creating} onClick={createPayment}>
            Tiếp tục thanh toán
          </Button>
        </Box>
      ) : (
        <Button fullWidth onClick={() => navigate(ROUTES.products)}>
          Khám phá sản phẩm
        </Button>
      )}
      {couponError ? <Text className={errorClass}>{couponError}</Text> : null}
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

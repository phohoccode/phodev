import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { EventName, events } from "zmp-sdk";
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
  SNACKBAR_MESSAGES,
  useAppSnackbar,
} from "@/components/feedback";
import { PaymentQr } from "@/components/checkout/payment-qr";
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
import { copyText } from "@/utils/clipboard";
import { formatCurrency } from "@/utils/format";
import {
  getUserFacingErrorMessage,
  isAuthError,
  normalizeApiError,
} from "@/services/api/errors";
import { ROUTES } from "@/constants/routes";

const statusLabel = (
  orderStatus: string,
  paymentStatus?: string,
  providerStatus?: string,
): string => {
  if (orderStatus === "refunded") return "Đã hoàn tiền";
  if (orderStatus === "cancelled") return "Đã hủy";
  if (orderStatus === "paid" || paymentStatus === "success") return "Đã thanh toán";
  if (providerStatus === "CANCELLED" || paymentStatus === "cancelled") return "Đã hủy";
  if (providerStatus === "EXPIRED") return "Đã hết hạn";
  if (providerStatus === "PROCESSING") return "Đang xác nhận";
  if (paymentStatus === "failed") return "Phiên thanh toán đã kết thúc";
  return "Chờ thanh toán";
};

const statusVariant = (
  orderStatus: string,
  paymentStatus?: string,
  providerStatus?: string,
): "success" | "warning" | "danger" | "neutral" | "info" => {
  if (orderStatus === "refunded") return "neutral";
  if (orderStatus === "paid" || paymentStatus === "success") return "success";
  if (orderStatus === "cancelled" || paymentStatus === "failed" || paymentStatus === "cancelled") return "danger";
  if (providerStatus === "CANCELLED" || providerStatus === "FAILED" || providerStatus === "EXPIRED") return "danger";
  if (providerStatus === "PROCESSING") return "info";
  return "warning";
};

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
  const { showSuccess, showInfo, showError } = useAppSnackbar();
  const orderId = new URLSearchParams(
    location.search ?? window.location.search,
  ).get("orderId");
  const cart = useSyncExternalStore(
    subscribeCart,
    getCachedCart,
    getCachedCart,
  );
  const [loading, setLoading] = useState(!cart || Boolean(orderId));
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState<CheckoutAttempt>();
  const [payment, setPayment] = useState<PayosPaymentResponse>();
  const [status, setStatus] = useState<OrderPaymentStatus>();
  const [creating, setCreating] = useState(false);
  const [checking, setChecking] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [cancelConfirmVisible, setCancelConfirmVisible] = useState(false);
  const [couponCode, setCouponCode] = useState<Record<string, string>>({});
  const [couponPending, setCouponPending] = useState<Record<string, boolean>>(
    {},
  );
  const [couponValidationErrors, setCouponValidationErrors] = useState<
    Record<string, string>
  >({});
  const pollingErrorShown = useRef(false);
  const requestInFlight = useRef(false);

  const applyStatus = useCallback((next: OrderPaymentStatus) => {
    setStatus(next);
    setPayment(
      next.payment
        ? {
            orderId: next.orderId,
            orderNumber: next.orderNumber,
            status: next.status,
            payment: next.payment,
          }
        : undefined,
    );
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    setPayment(undefined);
    setStatus(undefined);
    if (orderId) {
      try {
        const nextStatus = await checkoutApi.getOrderStatus(orderId);
        applyStatus(nextStatus);
      } catch (reason: unknown) {
        setError(
          getUserFacingErrorMessage(
            reason,
            SNACKBAR_MESSAGES.paymentStatusError,
          ),
        );
      }
      setLoading(false);
      return;
    }
    try {
      const nextCart = await refreshCart();
      setAttempt(getAttempt(nextCart));
    } catch (reason: unknown) {
      setError(
        getUserFacingErrorMessage(
          reason,
          "Không thể tải giỏ hàng. Vui lòng thử lại.",
        ),
      );
    }
    setLoading(false);
  }, [applyStatus, orderId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (
      !payment?.orderId ||
      status?.status === "paid" ||
      status?.status === "cancelled" ||
      status?.paymentAction === "RETRY" ||
      status?.payment?.status === "failed" ||
      status?.payment?.status === "cancelled"
    )
      return;
    let active = true;
    let attempts = 0;
    const poll = () => {
      if (requestInFlight.current) return;
      requestInFlight.current = true;
      checkoutApi.getOrderStatus(payment.orderId).then(
        (next) => {
          if (active) {
            pollingErrorShown.current = false;
            applyStatus(next);
          }
        },
        (reason: unknown) => {
          if (active && !pollingErrorShown.current) {
            if (isAuthError(reason)) return;
            pollingErrorShown.current = true;
            showError(
              getUserFacingErrorMessage(
                reason,
                SNACKBAR_MESSAGES.paymentStatusError,
              ),
              {
                dedupeKey: `payment:polling-error:${payment.orderId}`,
                dedupeWindowMs: 15_000,
              },
            );
          }
        },
      ).finally(() => {
        requestInFlight.current = false;
      });
    };
    const timer = globalThis.setInterval(() => {
      attempts += 1;
      poll();
      if (attempts >= 24) globalThis.clearInterval(timer);
    }, 5000);
    return () => {
      active = false;
      globalThis.clearInterval(timer);
    };
  }, [
    applyStatus,
    payment?.orderId,
    showError,
    status?.payment?.status,
    status?.status,
  ]);

  useEffect(() => {
    if (!payment?.orderId) return;
    const refreshOnResume = () => {
      if (requestInFlight.current) return;
      requestInFlight.current = true;
      checkoutApi.getOrderStatus(payment.orderId).then(
        applyStatus,
        () => undefined,
      ).finally(() => {
        requestInFlight.current = false;
      });
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") refreshOnResume();
    };
    events.on(EventName.AppResumed, refreshOnResume);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      events.off(EventName.AppResumed, refreshOnResume);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [applyStatus, payment?.orderId]);

  useEffect(() => {
    if (status?.status === "paid") {
      clearAttempt();
      refreshCart().catch((reason: unknown) =>
        setError(
          getUserFacingErrorMessage(
            reason,
            "Không thể đồng bộ giỏ hàng. Vui lòng thử lại.",
          ),
        ),
      );
    }
  }, [status?.status]);

  const createPayment = async () => {
    if ((!cart || !cart.items.length) && !orderId) return;
    if (creating) return;
    setCreating(true);
    setError(undefined);
    try {
      let targetOrderId = orderId;
      if (!targetOrderId) {
        if (!cart || !cart.items.length) return;
        const currentAttempt = attempt ?? getAttempt(cart);
        setAttempt(currentAttempt);
        const order = await checkoutApi.createOrder(currentAttempt.key);
        targetOrderId = order.id;
        setAttempt(updateAttempt(currentAttempt, { orderId: order.id }));
      }
      const result = await checkoutApi.createPayos(targetOrderId);
      setPayment(result);
      const nextStatus: OrderPaymentStatus = {
        orderId: result.orderId,
        orderNumber: result.orderNumber,
        status: result.status,
        paymentAction: result.paymentAction ?? "RESUME",
        total: result.payment?.amount ?? cart?.total ?? 0,
        payment: result.payment,
      };
      applyStatus(nextStatus);
      if (!orderId) {
        navigate(
          `${ROUTES.checkout}?orderId=${encodeURIComponent(result.orderId)}`,
        );
      }
    } catch (reason: unknown) {
      if (isAuthError(reason)) return;
      showError(
        getUserFacingErrorMessage(reason, SNACKBAR_MESSAGES.paymentCreateError),
      );
    } finally {
      setCreating(false);
    }
  };

  const checkPayment = async () => {
    if (!payment?.orderId || checking || requestInFlight.current) return;
    requestInFlight.current = true;
    setChecking(true);
    setError(undefined);
    try {
      const next = await checkoutApi.reconcilePayment(payment.orderId);
      applyStatus(next);
      if (next.status === "paid") return;
      if (next.payment?.providerStatus === "PROCESSING") {
        showInfo(SNACKBAR_MESSAGES.paymentProcessing, {
          dedupeKey: `payment:processing:${payment.orderId}`,
        });
      } else if (next.status === "pending") {
        showInfo(SNACKBAR_MESSAGES.paymentPending, {
          dedupeKey: `payment:pending:${payment.orderId}`,
        });
      }
    } catch (reason: unknown) {
      if (isAuthError(reason)) return;
      showError(
        getUserFacingErrorMessage(
          reason,
          SNACKBAR_MESSAGES.paymentStatusError,
        ),
        {
          dedupeKey: `payment:check-error:${payment.orderId}`,
        },
      );
    } finally {
      requestInFlight.current = false;
      setChecking(false);
    }
  };

  const openPaymentPage = async () => {
    const url = payment?.payment?.checkoutUrl;
    if (!url) return;
    try {
      await openPayosCheckout(url);
    } catch (reason: unknown) {
      if (isAuthError(reason)) return;
      showError(
        getUserFacingErrorMessage(reason, SNACKBAR_MESSAGES.paymentOpenError),
      );
    }
  };

  const cancelPayment = async () => {
    if (!payment?.orderId || canceling) return;
    setCanceling(true);
    setError(undefined);
    try {
      const next = await checkoutApi.cancelOrder(payment.orderId);
      applyStatus(next);
      setCancelConfirmVisible(false);
      showSuccess(SNACKBAR_MESSAGES.paymentCancelled);
    } catch (reason: unknown) {
      if (isAuthError(reason)) return;
      showError(
        getUserFacingErrorMessage(reason, SNACKBAR_MESSAGES.paymentStatusError),
      );
    } finally {
      setCanceling(false);
    }
  };

  const copyPaymentValue = async (value: string) => {
    const copied = await copyText(value);
    if (copied) {
      showSuccess(SNACKBAR_MESSAGES.paymentCopied);
    } else showError(SNACKBAR_MESSAGES.paymentCopyError);
  };

  const updateCouponCode = (itemId: string, value: string) => {
    setCouponCode((current) => ({ ...current, [itemId]: value }));
    setCouponValidationErrors((current) => {
      if (!current[itemId]) return current;
      const next = { ...current };
      delete next[itemId];
      return next;
    });
  };

  const applyCoupon = async (itemId: string) => {
    const code = couponCode[itemId]?.trim();
    if (!code) {
      setCouponValidationErrors((current) => ({
        ...current,
        [itemId]: "Vui lòng nhập mã giảm giá.",
      }));
      return;
    }
    if (couponPending[itemId]) return;

    setCouponPending((current) => ({ ...current, [itemId]: true }));
    setCouponValidationErrors((current) => {
      if (!current[itemId]) return current;
      const next = { ...current };
      delete next[itemId];
      return next;
    });
    try {
      const next = await checkoutApi.applyCoupon(itemId, code);
      setCachedCart(next);
      setAttempt(rotateAttempt(next));
      setCouponCode((current) => ({ ...current, [itemId]: "" }));
      showSuccess(SNACKBAR_MESSAGES.couponApplied, {
        dedupeKey: `coupon:applied:${itemId}`,
      });
    } catch (reason: unknown) {
      if (isAuthError(reason)) return;
      const normalized = normalizeApiError(reason);
      showError(
        getUserFacingErrorMessage(reason, SNACKBAR_MESSAGES.couponApplyError),
        {
          dedupeKey: `coupon:apply:${itemId}:${normalized.code ?? normalized.kind}`,
        },
      );
    } finally {
      setCouponPending((current) => {
        if (!current[itemId]) return current;
        const next = { ...current };
        delete next[itemId];
        return next;
      });
    }
  };

  const removeCoupon = async (itemId: string) => {
    if (couponPending[itemId]) return;
    setCouponPending((current) => ({ ...current, [itemId]: true }));
    try {
      const next = await checkoutApi.removeCoupon(itemId);
      setCachedCart(next);
      setAttempt(rotateAttempt(next));
      setCouponValidationErrors((current) => {
        if (!current[itemId]) return current;
        const nextErrors = { ...current };
        delete nextErrors[itemId];
        return nextErrors;
      });
      showSuccess(SNACKBAR_MESSAGES.couponRemoved, {
        dedupeKey: `coupon:removed:${itemId}`,
      });
    } catch (reason: unknown) {
      if (isAuthError(reason)) return;
      const normalized = normalizeApiError(reason);
      showError(
        getUserFacingErrorMessage(reason, SNACKBAR_MESSAGES.couponRemoveError),
        {
          dedupeKey: `coupon:remove:${itemId}:${normalized.code ?? normalized.kind}`,
        },
      );
    } finally {
      setCouponPending((current) => {
        if (!current[itemId]) return current;
        const next = { ...current };
        delete next[itemId];
        return next;
      });
    }
  };

  const cardClass =
    "mb-3.5 rounded-mini-lg border border-line bg-surface p-4 shadow-mini-soft";
  const mutedClass =
    "mt-1.5 flex min-w-0 flex-wrap items-center gap-1 text-xs leading-tight text-muted";
  const errorClass =
    "mt-3 block break-words text-sm leading-normal text-danger";
  const summaryClass = `${cardClass} grid gap-2.5`;
  const currentPayment = status?.payment ?? payment?.payment;
  const currentPaymentStatus = currentPayment?.status;
  const currentProviderStatus = currentPayment?.providerStatus ?? undefined;
  const paymentExpired = Boolean(
    currentPayment?.isExpired || currentProviderStatus === "EXPIRED",
  );
  const effectiveProviderStatus =
    paymentExpired &&
    (!currentProviderStatus ||
      ["PENDING", "PROCESSING"].includes(currentProviderStatus))
      ? "EXPIRED"
      : currentProviderStatus;
  const isPaymentEnded =
    status?.paymentAction === "RETRY" ||
    (status?.status === "pending" && status.paymentAction === "NONE") ||
    status?.status === "cancelled" ||
    status?.status === "refunded" ||
    currentPaymentStatus === "failed" ||
    currentPaymentStatus === "cancelled" ||
    currentProviderStatus === "CANCELLED" ||
    currentProviderStatus === "FAILED" ||
    currentProviderStatus === "EXPIRED" ||
    paymentExpired;

  if (loading) {
    return (
      <Page className="min-h-page w-full min-w-0">
        <LoadingState label="Đang kiểm tra trạng thái thanh toán..." />
      </Page>
    );
  }
  if (error && (!cart || Boolean(orderId && !status))) {
    return (
      <Page className="min-h-page w-full min-w-0">
        <ErrorState message={error} onRetry={load} />
      </Page>
    );
  }
  if (status?.status === "paid") {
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
  }
  if (status?.status === "cancelled") {
    return (
      <Page className="min-h-page w-full min-w-0">
        <Box className={`${cardClass} flex flex-col gap-3 pt-7 text-center`}>
          <Text.Title size="large">Thanh toán đã bị hủy</Text.Title>
          <Text>Đơn hàng {status.orderNumber} chưa được thanh toán.</Text>
          <Button variant="secondary" fullWidth onClick={() => navigate(ROUTES.orders)}>
            Quay lại đơn mua
          </Button>
        </Box>
      </Page>
    );
  }
  if (status?.status === "refunded") {
    return (
      <Page className="min-h-page w-full min-w-0">
        <Box className={`${cardClass} flex flex-col gap-3 pt-7 text-center`}>
          <Text.Title size="large">Đơn hàng đã hoàn tiền</Text.Title>
          <Text>Đơn hàng này không còn cần thanh toán.</Text>
          <Button variant="secondary" fullWidth onClick={() => navigate(ROUTES.orders)}>
            Quay lại đơn mua
          </Button>
        </Box>
      </Page>
    );
  }
  if (payment && status) {
    const amount = currentPayment?.amount ?? status.total;
    const description = currentPayment?.transferDescription ?? `CodeMarket ${payment.orderNumber}`;
    const bank = currentPayment?.bank;
    const showQr = !isPaymentEnded && currentPaymentStatus === "pending" && Boolean(currentPayment?.qrCode);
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
            Đơn hàng {payment.orderNumber}. Vui lòng chuyển đúng số tiền và nội dung.
          </Text>
        </div>
        <Box className={`${cardClass} flex flex-col gap-3`}>
          <div className="flex min-w-0 items-center gap-3 rounded-xl bg-warning-soft p-3.5">
            <span className="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl bg-[#ffe8b1] text-warning">
              <Icon icon={isPaymentEnded ? "zi-info-circle" : "zi-clock-1"} />
            </span>
            <div className="min-w-0 flex-1">
              <Text.Title size="normal">
                {statusLabel(status.status, currentPaymentStatus, effectiveProviderStatus)}
              </Text.Title>
              <Text size="small" className={mutedClass}>Đơn hàng {payment.orderNumber}</Text>
            </div>
            <StatusBadge
              label={statusLabel(status.status, currentPaymentStatus, effectiveProviderStatus)}
              variant={statusVariant(status.status, currentPaymentStatus, effectiveProviderStatus)}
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
              Không thể hiển thị mã QR lúc này. Bạn vẫn có thể mở trang payOS để thanh toán.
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
            <PaymentDetailRow label="Nội dung chuyển khoản" value={description} copyable onCopy={copyPaymentValue} />
            <PaymentDetailRow label="Mã ngân hàng" value={bank?.bin} />
            <PaymentDetailRow label="Số tài khoản" value={bank?.accountNumber} copyable onCopy={copyPaymentValue} />
            <PaymentDetailRow label="Chủ tài khoản" value={bank?.accountName} />
            <PaymentDetailRow label="Hạn thanh toán" value={currentPayment?.expiredAt ? new Date(currentPayment.expiredAt).toLocaleString("vi-VN") : undefined} />
          </div>
          {!isPaymentEnded ? (
            <Button
              fullWidth
              loading={checking}
              prefixIcon={checking ? undefined : <Icon icon="zi-retry" size={18} />}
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
          {status.status === "pending" && status.paymentAction === "RETRY" ? (
            isPaymentEnded ? (
              <Button
                fullWidth
                loading={creating}
                disabled={creating}
                prefixIcon={creating ? undefined : <Icon icon="zi-retry" size={18} />}
                onClick={() => void createPayment()}
              >
                {creating ? "Đang tạo phiên mới..." : "Thanh toán lại"}
              </Button>
            ) : null
          ) : null}
          {status.status === "pending" ? (
            <Button
              variant="tertiary"
              fullWidth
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
  ) {
    return (
      <Page className="min-h-page w-full min-w-0">
        <Box className={`${cardClass} flex flex-col gap-3 pt-7 text-center`}>
          <Text.Title size="large">Chưa có phiên thanh toán đang hoạt động</Text.Title>
          <Text>
            Phiên thanh toán trước đó không còn khả dụng. Bạn có thể tạo lại
            phiên thanh toán cho đúng đơn hàng này.
          </Text>
          <Button
            fullWidth
            loading={creating}
            disabled={creating}
            prefixIcon={creating ? undefined : <Icon icon="zi-retry" size={18} />}
            onClick={() => void createPayment()}
          >
            {creating ? "Đang tạo phiên mới..." : "Thanh toán lại"}
          </Button>
          <Button variant="secondary" fullWidth onClick={() => navigate(ROUTES.orders)}>
            Quay lại đơn mua
          </Button>
        </Box>
      </Page>
    );
  }
  if (orderId && status && !payment) {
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
          <Button variant="secondary" fullWidth onClick={() => navigate(ROUTES.orders)}>
            Quay lại đơn mua
          </Button>
        </Box>
      </Page>
    );
  }
  return (
    <Page className="min-h-page w-full min-w-0">
      <div className="mb-5 mt-1">
        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-brand">Đơn hàng</span>
        <Text className="block text-3xl font-semibold leading-tight">Kiểm tra lại đơn hàng.</Text>
        <Text className="mt-1.5 block leading-relaxed text-ink-soft">Kiểm tra lại sản phẩm và hoàn tất đơn hàng của bạn.</Text>
      </div>
      {error ? <Text className={errorClass}>{error}</Text> : null}
      <Box className={cardClass}>
        <div className="mb-3 flex min-w-0 flex-wrap items-start justify-between gap-3">
          <span className="block break-words text-lg font-semibold leading-tight">Sản phẩm</span>
          <span className="block break-words text-sm leading-tight text-muted">{cart?.items.length ?? 0} sản phẩm</span>
        </div>
        {cart?.items.length ? (
          cart.items.map((item) => (
            <div className="border-b border-line py-3 first:pt-0 last:border-0 last:pb-0" key={item.id}>
              <div className="flex min-w-0 items-center gap-2.5">
                <ProductImage className="h-[50px] w-14 shrink-0 rounded-lg object-cover" src={item.product.thumbnailUrl} alt={item.product.title} />
                <div className="min-w-0 flex-1">
                  <Text className="block overflow-hidden break-words text-base font-semibold leading-tight">{item.product.title}</Text>
                  <Text size="small" className={mutedClass}>{formatCurrency(item.lineTotal)}</Text>
                </div>
              </div>
              {item.coupon ? (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Text size="small" className="min-w-0 flex-1 basis-36 break-words">Mã {item.coupon.code} · giảm {formatCurrency(item.discountAmount)}</Text>
                  <Button className="shrink-0" size="small" variant="tertiary" prefixIcon={couponPending[item.id] ? undefined : <Icon icon="zi-close" size={18} />} loading={Boolean(couponPending[item.id])} disabled={Boolean(couponPending[item.id])} onClick={() => void removeCoupon(item.id)}>Bỏ mã</Button>
                </div>
              ) : (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Input
                    className="min-w-0 flex-1 basis-36"
                    placeholder="Nhập mã giảm giá"
                    value={couponCode[item.id] ?? ""}
                    status={couponValidationErrors[item.id] ? "error" : undefined}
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
                    <span
                      id={`coupon-error-${item.id}`}
                      className="sr-only"
                    >
                      {couponValidationErrors[item.id]}
                    </span>
                  ) : null}
                  <Button className="shrink-0" size="small" prefixIcon={couponPending[item.id] ? undefined : <Icon icon="zi-check" size={18} />} loading={Boolean(couponPending[item.id])} disabled={Boolean(couponPending[item.id])} onClick={() => void applyCoupon(item.id)}>Áp dụng</Button>
                </div>
              )}
              {item.couponError ? <Text size="small" className="mt-1 block break-words text-sm leading-tight text-danger">Mã giảm giá không còn hợp lệ.</Text> : null}
            </div>
          ))
        ) : (
          <EmptyState title="Giỏ hàng đang trống" message="Hãy thêm sản phẩm trước khi thanh toán." />
        )}
      </Box>
      {cart?.items.length ? (
        <Box className={summaryClass}>
          <Text className="flex min-w-0 items-baseline justify-between gap-3">Tạm tính <strong className="ml-auto shrink-0 whitespace-nowrap tabular-nums">{formatCurrency(cart.subtotal)}</strong></Text>
          <Text className="flex min-w-0 items-baseline justify-between gap-3">Giảm giá <strong className="ml-auto shrink-0 whitespace-nowrap tabular-nums">{cart.discountTotal > 0 ? `-${formatCurrency(cart.discountTotal)}` : formatCurrency(0)}</strong></Text>
          <Text className="flex min-w-0 items-baseline justify-between gap-3 border-t border-line pt-3 text-[17px] font-bold">Tổng cộng <strong className="ml-auto shrink-0 whitespace-nowrap tabular-nums">{formatCurrency(cart.total)}</strong></Text>
          <Button fullWidth loading={creating} onClick={() => void createPayment()}>Tiếp tục thanh toán</Button>
        </Box>
      ) : (
        <Button fullWidth onClick={() => navigate(ROUTES.products)}>Khám phá sản phẩm</Button>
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

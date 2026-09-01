import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { EventName, events } from "zmp-sdk";
import { useNavigate } from "zmp-ui";
import { SNACKBAR_MESSAGES, useAppSnackbar } from "@/components/feedback";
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
import {
  getUserFacingErrorMessage,
  isAuthError,
  normalizeApiError,
} from "@/services/api/errors";
import { ROUTES } from "@/constants/routes";

export function useCheckout(orderId: string | null) {
  const navigate = useNavigate();
  const { showSuccess, showInfo, showError } = useAppSnackbar();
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
    ) {
      return;
    }
    let active = true;
    let attempts = 0;
    const poll = () => {
      if (requestInFlight.current) return;
      requestInFlight.current = true;
      checkoutApi
        .getOrderStatus(payment.orderId)
        .then(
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
        )
        .finally(() => {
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
      checkoutApi
        .getOrderStatus(payment.orderId)
        .then(applyStatus, () => undefined)
        .finally(() => {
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
        getUserFacingErrorMessage(reason, SNACKBAR_MESSAGES.paymentStatusError),
        { dedupeKey: `payment:check-error:${payment.orderId}` },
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
    if (copied) showSuccess(SNACKBAR_MESSAGES.paymentCopied);
    else showError(SNACKBAR_MESSAGES.paymentCopyError);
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

  return {
    amount: currentPayment?.amount ?? status?.total ?? 0,
    applyCoupon,
    cancelPayment,
    cancelConfirmVisible,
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
    effectiveProviderStatus,
    error,
    isPaymentEnded,
    load,
    loading,
    openPaymentPage,
    payment,
    removeCoupon,
    setCancelConfirmVisible,
    status,
    updateCouponCode,
    currentPayment,
    currentPaymentStatus,
    description:
      currentPayment?.transferDescription ??
      (payment ? `CodeMarket ${payment.orderNumber}` : ""),
    bank: currentPayment?.bank,
    showQr:
      !isPaymentEnded &&
      currentPaymentStatus === "pending" &&
      Boolean(currentPayment?.qrCode),
  };
}

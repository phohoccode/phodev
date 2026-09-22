"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  ArrowRight,
  Loader2,
  ReceiptText,
  RefreshCw,
  SearchCheck,
} from "lucide-react";
import { Button, buttonClassName } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api";
import { emitCartChanged } from "@/lib/cart-state";
import {
  clearCheckoutAttempt,
  fingerprintCart,
  getOrCreateCheckoutAttempt,
  rotateCheckoutAttempt,
  updateCheckoutAttempt,
  type CheckoutAttempt,
} from "@/lib/checkout-attempt";
import { cartApi, orderApi, paymentApi } from "@/lib/commerce";
import { formatCurrency } from "@/lib/utils";
import type {
  Cart,
  OrderPaymentStatus,
  PayosPaymentResponse,
} from "@/types/order";
import QRCode from "react-qr-code";
import { StatusBadge } from "@/components/admin/status-badge";
import { ContactAdminDialog } from "@/components/support/contact-admin-dialog";

const ORDER_NOT_PAYABLE_CODE = "ORDER_NOT_PAYABLE";

function isTerminalCheckout(status: OrderPaymentStatus) {
  if (
    status.status === "pending" &&
    status.payment?.providerStatus?.toUpperCase() === "PAID"
  ) {
    return false;
  }
  return (
    status.status === "cancelled" ||
    status.status === "refunded" ||
    status.payment?.status === "failed" ||
    status.payment?.status === "cancelled"
  );
}

function isTransientPaymentStatusError(error: unknown) {
  return (
    (error instanceof ApiError && error.status >= 500) ||
    error instanceof TypeError
  );
}

function shouldResolvePayment(status: OrderPaymentStatus) {
  if (status.status !== "pending") return false;
  if (
    status.payment?.status === "success" ||
    status.payment?.providerStatus?.toUpperCase() === "PAID"
  ) {
    return false;
  }
  if (status.paymentAction === "RETRY") return true;
  return Boolean(
    status.payment?.isExpired ||
      (status.paymentAction === "RESUME" &&
        (!status.payment ||
          status.payment.status !== "pending" ||
          !status.payment.checkoutUrl)),
  );
}

function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const orderIdFromUrl = searchParams.get("orderId");
  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [checking, setChecking] = useState(false);
  const [payment, setPayment] = useState<PayosPaymentResponse | null>(null);
  const [status, setStatus] = useState<OrderPaymentStatus | null>(null);
  const [message, setMessage] = useState("");
  const [contactOpen, setContactOpen] = useState(false);
  const [toastType, setToastType] = useState<"success" | "error" | "warning">(
    "success",
  );
  const pollCount = useRef(0);
  const creatingRef = useRef(false);
  const checkingRef = useRef(false);
  const checkoutAttemptRef = useRef<CheckoutAttempt | null>(null);

  async function resetTerminalCheckout(orderId: string, notice: string) {
    clearCheckoutAttempt(orderId);
    checkoutAttemptRef.current = null;
    setPayment(null);
    setStatus(null);
    router.replace("/checkout");
    setToastType("warning");
    setMessage(notice);

    try {
      const nextCart = await cartApi.getCart();
      setCart(nextCart);
      if (nextCart.items.length > 0) {
        checkoutAttemptRef.current = rotateCheckoutAttempt(nextCart);
      }
    } catch {
      setToastType("error");
      setMessage(
        "Lượt thanh toán cũ đã được kết thúc nhưng chưa thể tải lại giỏ hàng. Vui lòng tải lại trang.",
      );
    }
  }

  function applyPaymentResult(
    result: PayosPaymentResponse,
    fallbackTotal = 0,
  ) {
    setPayment(result);
    setStatus({
      orderId: result.orderId,
      orderNumber: result.orderNumber,
      status: result.status,
      total: result.payment?.amount ?? fallbackTotal,
      paymentAction: result.paymentAction,
      payment: result.payment,
    });
  }

  async function requestPayosPayment(orderId: string, fallbackTotal = 0) {
    const result = await paymentApi.createPayos(orderId);
    applyPaymentResult(result, fallbackTotal);
    router.replace(`/checkout?orderId=${result.orderId}`);
    return result;
  }

  async function resumePayosPayment(orderId: string, total: number) {
    if (creatingRef.current) return null;
    creatingRef.current = true;
    setCreating(true);
    setMessage("");
    try {
      return await requestPayosPayment(orderId, total);
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  }

  async function renewPaymentFromCheckout(orderId: string, total: number) {
    try {
      const result = await resumePayosPayment(orderId, total);
      if (result) {
        setToastType("success");
        setMessage("Đã tạo mã thanh toán mới.");
      }
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Không thể tạo mã thanh toán.",
      );
    }
  }

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        if (orderIdFromUrl) {
          const nextStatus = await paymentApi.getOrderStatus(orderIdFromUrl);
          if (!active) return;
          if (isTerminalCheckout(nextStatus)) {
            await resetTerminalCheckout(
              orderIdFromUrl,
              "Đơn hàng trước đã kết thúc. Hệ thống đã sẵn sàng tạo đơn hàng mới.",
            );
            return;
          }
          if (shouldResolvePayment(nextStatus)) {
            setStatus(nextStatus);
            setPayment(
              nextStatus.payment
                ? {
                    orderId: nextStatus.orderId,
                    orderNumber: nextStatus.orderNumber,
                    status: nextStatus.status,
                    paymentAction: nextStatus.paymentAction,
                    payment: nextStatus.payment,
                  }
                : null,
            );
            const result = await resumePayosPayment(
              nextStatus.orderId,
              nextStatus.total,
            );
            if (result) {
              setToastType("success");
              setMessage(
                result.paymentAction === "RESUME"
                  ? "Đã khôi phục phiên thanh toán."
                  : "Đã tạo mã thanh toán mới.",
              );
            }
            return;
          }
          setStatus(nextStatus);
          setPayment({
            orderId: nextStatus.orderId,
            orderNumber: nextStatus.orderNumber,
            status: nextStatus.status,
            paymentAction: nextStatus.paymentAction,
            payment: nextStatus.payment,
          });
          if (nextStatus.status === "paid") {
            clearCheckoutAttempt(orderIdFromUrl);
            checkoutAttemptRef.current = null;
            emitCartChanged(null);
          }
          return;
        }

        const nextCart = await cartApi.getCart();
        if (!active) return;
        setCart(nextCart);
        if (nextCart.items.length > 0) {
          const attempt = getOrCreateCheckoutAttempt(nextCart);
          checkoutAttemptRef.current = attempt;
          if (attempt.orderId) {
            const nextStatus = await paymentApi.getOrderStatus(attempt.orderId);
            if (!active) return;
            if (nextStatus.status === "paid") {
              clearCheckoutAttempt(attempt.orderId);
              checkoutAttemptRef.current = null;
              setStatus(nextStatus);
              setPayment({
                orderId: nextStatus.orderId,
                orderNumber: nextStatus.orderNumber,
                status: nextStatus.status,
                paymentAction: nextStatus.paymentAction,
                payment: nextStatus.payment,
              });
              emitCartChanged(null);
            } else if (isTerminalCheckout(nextStatus)) {
              checkoutAttemptRef.current = rotateCheckoutAttempt(nextCart);
              setToastType("warning");
              setMessage(
                "Đơn hàng trước đã kết thúc. Hệ thống đã tạo lượt thanh toán mới.",
              );
            } else if (nextStatus.payment) {
              setStatus(nextStatus);
              setPayment({
                orderId: nextStatus.orderId,
                orderNumber: nextStatus.orderNumber,
                status: nextStatus.status,
                paymentAction: nextStatus.paymentAction,
                payment: nextStatus.payment,
              });
              router.replace(`/checkout?orderId=${nextStatus.orderId}`);
            }
          }
        }
      } catch (error) {
        if (!active) return;
        setToastType("error");
        setMessage(
          error instanceof Error
            ? error.message
            : "Không thể tải trang thanh toán.",
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [orderIdFromUrl]);

  useEffect(() => {
    if (!payment?.orderId || status?.status === "paid") return;
    pollCount.current = 0;
    const timer = window.setInterval(() => {
      pollCount.current += 1;
      void checkStatus(false);
      if (pollCount.current >= 20) window.clearInterval(timer);
    }, 12000);
    return () => window.clearInterval(timer);
  }, [payment?.orderId, status?.status]);

  async function createPayosPayment() {
    if (creatingRef.current || !cart) return;
    creatingRef.current = true;
    setCreating(true);
    setMessage("");

    try {
      const cartFingerprint = fingerprintCart(cart);
      if (checkoutAttemptRef.current?.cartFingerprint !== cartFingerprint) {
        checkoutAttemptRef.current = getOrCreateCheckoutAttempt(cart);
      }
      const attempt =
        checkoutAttemptRef.current ?? getOrCreateCheckoutAttempt(cart);
      checkoutAttemptRef.current = attempt;

      const order = await orderApi.createFromCart(attempt.idempotencyKey);
      checkoutAttemptRef.current = updateCheckoutAttempt(attempt, {
        orderId: order.id,
      });
      const result = await requestPayosPayment(order.id, order.total);
      checkoutAttemptRef.current = updateCheckoutAttempt(
        checkoutAttemptRef.current,
        {
          orderId: result.orderId,
          paymentId: result.payment?.id,
        },
      );
      setToastType("success");
      setMessage("Đã tạo mã thanh toán payOS.");
    } catch (error) {
      if (error instanceof ApiError && error.code === ORDER_NOT_PAYABLE_CODE) {
        const staleOrderId = checkoutAttemptRef.current?.orderId;
        if (staleOrderId) {
          await resetTerminalCheckout(
            staleOrderId,
            "Đơn hàng trước đã kết thúc. Vui lòng thử lại để tạo thanh toán mới.",
          );
          return;
        }
      }
      setToastType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Không thể tạo thanh toán payOS.",
      );
    } finally {
      creatingRef.current = false;
      setCreating(false);
      window.setTimeout(() => setMessage(""), 2600);
    }
  }

  async function checkStatus(showToast = true) {
    if (!payment?.orderId || checkingRef.current) return;
    checkingRef.current = true;
    setChecking(true);
    try {
      const nextStatus = await paymentApi.getOrderStatus(payment.orderId);
      if (nextStatus.status === "paid") {
        setStatus(nextStatus);
        setPayment({
          orderId: nextStatus.orderId,
          orderNumber: nextStatus.orderNumber,
          status: nextStatus.status,
          paymentAction: nextStatus.paymentAction,
          payment: nextStatus.payment,
        });
        clearCheckoutAttempt(nextStatus.orderId);
        checkoutAttemptRef.current = null;
        emitCartChanged(null);
        setToastType("success");
        setMessage("Thanh toán đã được xác nhận.");
      } else if (isTerminalCheckout(nextStatus)) {
        await resetTerminalCheckout(
          nextStatus.orderId,
          "Lượt thanh toán trước đã kết thúc. Hệ thống đã sẵn sàng tạo đơn hàng mới.",
        );
      } else if (shouldResolvePayment(nextStatus)) {
        setStatus(nextStatus);
        setPayment(
          nextStatus.payment
            ? {
                orderId: nextStatus.orderId,
                orderNumber: nextStatus.orderNumber,
                status: nextStatus.status,
                paymentAction: nextStatus.paymentAction,
                payment: nextStatus.payment,
              }
            : null,
        );
        if (showToast) {
          setToastType("warning");
          setMessage(
            nextStatus.payment?.isExpired
              ? "Mã thanh toán đã hết hạn. Hãy tạo mã mới để tiếp tục."
              : "Đơn hàng cần tạo lại phiên thanh toán.",
          );
        }
      } else {
        setStatus(nextStatus);
        setPayment({
          orderId: nextStatus.orderId,
          orderNumber: nextStatus.orderNumber,
          status: nextStatus.status,
          paymentAction: nextStatus.paymentAction,
          payment: nextStatus.payment,
        });
        if (!showToast) return;
        setToastType("warning");
        setMessage("Đơn hàng vẫn đang chờ xác nhận thanh toán.");
      }
    } catch (error) {
      if (isTransientPaymentStatusError(error)) {
        setToastType("warning");
        setMessage(
          "Đang xác nhận thanh toán. Kết nối tạm thời gián đoạn; hệ thống sẽ tự kiểm tra lại. Không thanh toán lần nữa.",
        );
      } else {
        setToastType("error");
        setMessage(
          error instanceof Error
            ? error.message
            : "Không thể kiểm tra trạng thái.",
        );
      }
    } finally {
      checkingRef.current = false;
      setChecking(false);
      if (showToast) window.setTimeout(() => setMessage(""), 2600);
    }
  }

  const currentPayment = payment?.payment ?? status?.payment ?? null;
  const externallyPaidPending =
    status?.status === "pending" &&
    currentPayment?.providerStatus?.toUpperCase() === "PAID";

  return (
    <div className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      <div className="neo-panel mb-6 bg-acid p-6">
        <p className="text-sm font-black uppercase text-black">Thanh toán</p>
        <h1 className="mt-2 neo-page-title">Thanh toán qua payOS</h1>
      </div>

      {loading ? (
        <div className="neo-card p-6 font-black">Đang tải...</div>
      ) : null}

      {status?.status === "paid" ? (
        <div className="neo-card bg-white p-8 text-center">
          <CheckCircle2 aria-hidden="true" className="mx-auto h-16 w-16 fill-grass text-black" />
          <h2 className="mt-4 neo-section-title">Đã thanh toán</h2>
          <p className="mt-2 font-semibold text-muted">
            Đơn hàng {status.orderNumber} đã được xác nhận thanh toán.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              href="/dashboard/purchases"
              className={buttonClassName("secondary")}
            >
              <ReceiptText aria-hidden="true" className="h-4 w-4 shrink-0" />
              Đơn mua
            </Link>
            <Link
              href="/dashboard/downloads"
              className={buttonClassName("yellow")}
            >
              <Download aria-hidden="true" className="h-4 w-4 shrink-0" />
              Tải xuống
            </Link>
          </div>
        </div>
      ) : null}

      {!loading &&
      orderIdFromUrl &&
      status?.status === "pending" &&
      !payment ? (
        <div className="neo-card bg-white p-8 text-center">
          <h2 className="neo-card-title">Chưa có phiên thanh toán</h2>
          <p className="mt-2 font-semibold text-muted">
            Đơn hàng vẫn có thể thanh toán. Hãy thử tạo lại mã thanh toán.
          </p>
          {status.paymentAction === "RETRY" ? (
            <Button
              type="button"
              variant="pink"
              className="mt-5"
              disabled={creating}
              onClick={() => {
                void resumePayosPayment(status.orderId, status.total).catch(
                  (error) => {
                    setToastType("error");
                    setMessage(
                      error instanceof Error
                        ? error.message
                        : "Không thể tạo mã thanh toán.",
                    );
                  },
                );
              }}
            >
              {creating ? (
                <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <RefreshCw aria-hidden="true" className="h-4 w-4 shrink-0" />
              )}
              {creating ? "Đang tạo..." : "Tạo mã thanh toán mới"}
            </Button>
          ) : null}
        </div>
      ) : null}

      {!loading &&
      !orderIdFromUrl &&
      !payment &&
      (!cart || cart.items.length === 0) ? (
        <div className="neo-card bg-white p-8 text-center">
          <h2 className="neo-card-title">Không có gì để thanh toán</h2>
          <Link href="/products" className={buttonClassName("yellow", "mt-5")}>
            <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
            Xem sản phẩm
          </Link>
        </div>
      ) : null}

      {!loading && !payment && cart && cart.items.length > 0 ? (
        <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="neo-card bg-white p-5">
            <h2 className="border-b-2 border-black pb-3 neo-card-title">
              Tóm tắt đơn hàng
            </h2>
            <div className="mt-4 grid gap-3">
              {cart.items.map((item) => (
                <div
                  key={item.id}
                  className="flex min-w-0 justify-between gap-4 border-2 border-black bg-paper p-3 shadow-brutal-sm"
                >
                  <div className="min-w-0">
                    <p
                      className="line-clamp-2 break-words font-black text-black"
                      title={item.product.title}
                    >
                      {item.product.title}
                    </p>
                    {item.coupon && !item.couponError ? (
                      <p className="mt-1 text-xs font-black uppercase text-muted">
                        {item.coupon.code} · Giảm{" "}
                        {formatCurrency(item.discountAmount)}
                      </p>
                    ) : null}
                  </div>
                  <p
                    className="shrink-0 text-right font-black tracking-tight text-black tabular-nums"
                    title={formatCurrency(item.lineTotal)}
                  >
                    {formatCurrency(item.lineTotal)}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <aside className="neo-card h-fit bg-white p-5">
            <p className="neo-label">Phương thức thanh toán</p>
            <p className="mt-2 border-2 border-black bg-paper p-3 text-sm font-black uppercase shadow-brutal-sm">
              payOS QR
            </p>
            <div className="mt-5 flex min-w-0 justify-between gap-3 text-lg font-black sm:text-xl">
              <span>Tạm tính</span>
              <span
                className="min-w-0 break-words text-right tracking-tight tabular-nums"
                title={formatCurrency(cart.subtotal)}
              >
                {formatCurrency(cart.subtotal)}
              </span>
            </div>
            <div className="mt-2 flex min-w-0 justify-between gap-3 font-black text-punch">
              <span>Giảm giá</span>
              <span>-{formatCurrency(cart.discountTotal)}</span>
            </div>
            <div className="mt-3 flex min-w-0 justify-between gap-3 border-t-2 border-black pt-3 text-lg font-black sm:text-xl">
              <span>Tổng cộng</span>
              <span
                className="text-right tabular-nums"
                title={formatCurrency(cart.total)}
              >
                {formatCurrency(cart.total)}
              </span>
            </div>
            <Button
              type="button"
              variant="pink"
              className="mt-5 w-full"
              disabled={creating}
              onClick={createPayosPayment}
            >
              {creating ? (
                <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <CreditCard aria-hidden="true" className="h-4 w-4 shrink-0" />
              )}
              {creating ? "Đang tạo..." : "Tạo thanh toán payOS"}
            </Button>
          </aside>
        </div>
      ) : null}

      {payment && status?.status !== "paid" ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="neo-card bg-white p-6">
            <h2 className="neo-card-title">
              {currentPayment?.isExpired
                ? "Mã thanh toán đã hết hạn"
                : externallyPaidPending
                ? "Thanh toán đã được ghi nhận, hệ thống đang đồng bộ"
                : "Quét QR hoặc mở link payOS"}
            </h2>
            <p className="mt-2 font-semibold text-muted">
              Đơn hàng #{payment.orderNumber} đang được xử lý thanh toán. Bạn sẽ
              có thể tải file ngay sau khi hệ thống xác nhận thanh toán thành
              công.
            </p>
            <p className="mt-2 font-semibold text-muted">
              Nếu bạn đã thanh toán thành công nhưng trạng thái vẫn chưa cập
              nhật, vui lòng đợi trong giây lát hoặc{" "}
              <button
                type="button"
                className="font-semibold text-[#ff7a70] underline decoration-2 underline-offset-2"
                onClick={() => setContactOpen(true)}
              >
                liên hệ quản trị viên
              </button>{" "}
              để được hỗ trợ nhanh chóng.
            </p>
            {currentPayment?.qrCode &&
            !currentPayment.isExpired &&
            !externallyPaidPending ? (
              <div className="mt-5 inline-block sm:w-auto w-full border-2 border-black bg-white p-3 shadow-brutal">
                <div className="sm:h-64 sm:w-64 w-full h-full object-contain">
                  <QRCode
                    value={currentPayment.qrCode}
                    size={256}
                    bgColor="#ffffff"
                    style={{ height: "auto", maxWidth: "100%", width: "100%" }}
                    fgColor="#000000"
                    level="H"
                  />
                </div>
              </div>
            ) : null}
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              {currentPayment?.isExpired ? (
                <Button
                  type="button"
                  variant="pink"
                  disabled={creating || checking}
                  onClick={() =>
                    void renewPaymentFromCheckout(
                      payment.orderId,
                      status?.total ?? currentPayment.amount,
                    )
                  }
                >
                  {creating ? (
                    <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
                  ) : (
                    <RefreshCw aria-hidden="true" className="h-4 w-4 shrink-0" />
                  )}
                  {creating ? "Đang tạo..." : "Tạo mã thanh toán mới"}
                </Button>
              ) : null}
              {currentPayment?.checkoutUrl &&
              !currentPayment.isExpired &&
              !externallyPaidPending ? (
                <a
                  href={currentPayment.checkoutUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonClassName("pink")}
                >
                  <CreditCard aria-hidden="true" className="h-4 w-4 shrink-0" />
                  Thanh toán qua payOS
                  <ExternalLink aria-hidden="true" className="h-4 w-4" />
                </a>
              ) : null}
              <Button
                type="button"
                variant="yellow"
                disabled={checking}
                onClick={() => checkStatus(true)}
              >
                {checking ? (
                  <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
                ) : (
                  <SearchCheck aria-hidden="true" className="h-4 w-4 shrink-0" />
                )}
                {checking ? "Đang kiểm tra trạng thái..." : "Tôi đã thanh toán, kiểm tra trạng thái"}
              </Button>
            </div>
          </section>

          <aside className="neo-card h-fit bg-white p-5">
            <p className="neo-label">Thông tin thanh toán</p>
            <div className="mt-4 grid gap-3 text-sm font-black">
              <div className="flex justify-between gap-3">
                <span>Mã đơn</span>
                <span className="break-all text-right">
                  {payment.orderNumber}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span>Số tiền</span>
                <span className="text-right tabular-nums">
                  {formatCurrency(currentPayment?.amount ?? status?.total ?? 0)}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span>Trạng thái</span>
                <StatusBadge
                  value={status?.status ?? payment.status}
                  domain={status ? "order" : "payment"}
                />
              </div>
            </div>
          </aside>
        </div>
      ) : null}

      <Toast message={message} type={toastType} />
      <ContactAdminDialog open={contactOpen} onOpenChange={setContactOpen} />
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-3 py-4 font-black uppercase sm:px-6 sm:py-6 lg:px-8 lg:py-8">
          Đang tải...
        </div>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}

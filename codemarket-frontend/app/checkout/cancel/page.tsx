"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ReceiptText, ShoppingCart } from "lucide-react";
import { buttonClassName } from "@/components/ui/button";
import { orderApi, paymentApi } from "@/lib/commerce";
import { clearCheckoutAttempt } from "@/lib/checkout-attempt";
import { getUserFacingErrorMessage } from "@/lib/api";

type CancelState = "loading" | "cancelled" | "paid" | "error";

function CheckoutCancelContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get("orderId") ?? "";
  const [state, setState] = useState<CancelState>("loading");
  const [message, setMessage] = useState(
    "Đang hủy đơn hàng và giải phóng mã giảm giá...",
  );

  useEffect(() => {
    async function cancel() {
      if (!orderId) {
        setState("error");
        setMessage("Không tìm thấy mã đơn hàng trong đường dẫn trả về.");
        return;
      }
      try {
        const result = await orderApi.cancel(orderId);
        if (result.status === "paid" || result.status === "refunded") {
          setState("paid");
          setMessage("Thanh toán đã được xác nhận; đơn hàng không thể hủy.");
          return;
        }
        clearCheckoutAttempt(result.orderId);
        setState("cancelled");
        setMessage("Đơn hàng chưa thanh toán đã được hủy an toàn.");
      } catch (error) {
        try {
          const current = await paymentApi.getOrderStatus(orderId);
          if (current.status === "paid" || current.status === "refunded") {
            setState("paid");
            setMessage(
              "Thanh toán đã được xác nhận. Nếu cần, hãy gửi yêu cầu hoàn tiền từ Đơn mua.",
            );
            return;
          }
          if (current.status === "cancelled") {
            clearCheckoutAttempt(current.orderId);
            setState("cancelled");
            setMessage("Đơn hàng chưa thanh toán đã được hủy an toàn.");
            return;
          }
        } catch {
          // Preserve the cancellation error when status lookup also fails.
        }
        setState("error");
        setMessage(getUserFacingErrorMessage(error, "Không thể hủy đơn hàng."));
      }
    }
    void cancel();
  }, [orderId]);

  return (
    <div className="mx-auto max-w-3xl px-3 py-6 sm:px-4 sm:py-8 lg:py-10">
      <div className="neo-card bg-white p-6 text-center sm:p-8">
        <h1 className="neo-section-title">
          {state === "paid"
            ? "Thanh toán đã được ghi nhận"
            : "Thanh toán đã hủy"}
        </h1>
        <p className="mt-3 font-semibold text-muted">{message}</p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          {state === "paid" ? (
            <Link
              href="/dashboard/purchases"
              className={buttonClassName("yellow")}
            >
              <ReceiptText aria-hidden="true" className="h-4 w-4 shrink-0" />
              Xem đơn mua
            </Link>
          ) : (
            <Link href="/cart" className={buttonClassName("yellow")}>
              <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
              Về giỏ hàng
            </Link>
          )}
          <Link href="/products" className={buttonClassName("secondary")}>
            <ShoppingCart aria-hidden="true" className="h-4 w-4 shrink-0" />
            Tiếp tục mua sắm
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function CheckoutCancelPage() {
  return (
    <Suspense
      fallback={<div className="p-6 font-black uppercase">Đang tải...</div>}
    >
      <CheckoutCancelContent />
    </Suspense>
  );
}

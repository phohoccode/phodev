"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Download, ReceiptText } from "lucide-react";
import { buttonClassName } from "@/components/ui/button";
import { paymentApi } from "@/lib/commerce";
import { getUserFacingErrorMessage } from "@/lib/api";
import type { OrderPaymentStatus } from "@/types/order";

function CheckoutSuccessContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get("orderId") ?? "";
  const [status, setStatus] = useState<OrderPaymentStatus | null>(null);
  const [message, setMessage] = useState("Đang kiểm tra thanh toán...");

  useEffect(() => {
    async function run() {
      if (!orderId) {
        setMessage("Không tìm thấy mã đơn hàng trong đường dẫn trả về.");
        return;
      }
      try {
        const result = await paymentApi.getOrderStatus(orderId);
        setStatus(result);
        setMessage(
          result.status === "paid"
            ? "Thanh toán đã được xác nhận."
            : "Thanh toán chưa được xác nhận. Vui lòng đợi trong giây lát.",
        );
      } catch (error) {
        setMessage(getUserFacingErrorMessage(error, "Không thể kiểm tra thanh toán."));
      }
    }
    void run();
  }, [orderId]);

  return (
    <div className="mx-auto max-w-3xl px-3 py-6 sm:px-4 sm:py-8 lg:py-10">
      <div className="neo-card bg-white p-6 text-center sm:p-8">
        <h1 className="neo-section-title">Kết quả thanh toán</h1>
        <p className="mt-3 font-semibold text-muted">{message}</p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          {status?.status === "paid" ? (
            <Link href="/dashboard/downloads" className={buttonClassName("yellow")}>
              <Download aria-hidden="true" className="h-4 w-4 shrink-0" />
              Tải sản phẩm
            </Link>
          ) : (
            <Link href="/checkout" className={buttonClassName("yellow")}>
              <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
              Quay lại thanh toán
            </Link>
          )}
          <Link href="/dashboard/purchases" className={buttonClassName("secondary")}>
            <ReceiptText aria-hidden="true" className="h-4 w-4 shrink-0" />
            Đơn mua
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <Suspense fallback={<div className="p-6 font-black uppercase">Đang tải...</div>}>
      <CheckoutSuccessContent />
    </Suspense>
  );
}

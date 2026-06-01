"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { buttonClassName } from "@/components/ui/button";
import { paymentApi } from "@/lib/commerce";
import type { OrderPaymentStatus } from "@/types/order";

function CheckoutSuccessContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get("orderId") ?? "";
  const [status, setStatus] = useState<OrderPaymentStatus | null>(null);
  const [message, setMessage] = useState("Đang kiểm tra trạng thái thanh toán...");

  useEffect(() => {
    async function run() {
      if (!orderId) {
        setMessage("Không tìm thấy mã đơn hàng trong đường dẫn trả về.");
        return;
      }
      try {
        const result = await paymentApi.getOrderStatus(orderId);
        setStatus(result);
        setMessage(result.status === "paid" ? "Thanh toán thành công." : "Đang chờ xác nhận thanh toán.");
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Không thể kiểm tra thanh toán.");
      }
    }
    void run();
  }, [orderId]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="neo-card bg-white p-8 text-center">
        <h1 className="text-3xl font-black uppercase text-black">Kết quả thanh toán</h1>
        <p className="mt-3 font-semibold text-muted">{message}</p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          {status?.status === "paid" ? (
            <Link href="/dashboard/downloads" className={buttonClassName("yellow")}>Tải sản phẩm</Link>
          ) : (
            <Link href="/checkout" className={buttonClassName("yellow")}>Quay lại checkout</Link>
          )}
          <Link href="/dashboard/purchases" className={buttonClassName("secondary")}>Đơn mua</Link>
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

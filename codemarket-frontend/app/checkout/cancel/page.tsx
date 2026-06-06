import Link from "next/link";
import { buttonClassName } from "@/components/ui/button";

export default function CheckoutCancelPage() {
  return (
    <div className="mx-auto max-w-3xl px-3 py-6 sm:px-4 sm:py-8 lg:py-10">
      <div className="neo-card bg-white p-6 text-center sm:p-8">
        <h1 className="neo-section-title">Thanh toán đã hủy</h1>
        <p className="mt-3 font-semibold text-muted">
          Giao dịch payOS chưa được xác nhận. Bạn có thể quay lại giỏ hàng hoặc tạo lại thanh toán.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/checkout" className={buttonClassName("yellow")}>Thanh toán lại</Link>
          <Link href="/cart" className={buttonClassName("secondary")}>Về giỏ hàng</Link>
        </div>
      </div>
    </div>
  );
}

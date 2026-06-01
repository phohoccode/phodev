import Link from "next/link";
import { buttonClassName } from "@/components/ui/button";

export default function CheckoutCancelPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="neo-card bg-white p-8 text-center">
        <h1 className="text-3xl font-black uppercase text-black">Thanh toán đã hủy</h1>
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

"use client";

import { useState } from "react";
import { Check, Copy, TicketPercent } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";
import type { ProductCoupon } from "@/types/product";

export function ProductCoupons({ coupons }: { coupons: ProductCoupon[] }) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  if (!coupons.length) return null;

  const visible = expanded ? coupons : coupons.slice(0, 3);

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
      window.setTimeout(() => setCopied(null), 2200);
    } catch {
      setCopied(null);
    }
  }

  return (
    <section className="mt-5 border-2 border-black bg-paper p-3 shadow-brutal-sm" aria-labelledby="product-coupon-title">
      <h2 id="product-coupon-title" className="flex items-center gap-2 text-xs font-black uppercase">
        <TicketPercent className="h-4 w-4" /> Mã giảm giá
      </h2>
      <div className="mt-3 grid gap-2">
        {visible.map((coupon) => (
          <div key={coupon.id} className="grid min-w-0 gap-2 border-2 border-black bg-white p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div className="min-w-0">
              <p className="break-all font-black text-black">{coupon.code}</p>
              <p className="mt-0.5 text-xs font-bold text-muted">
                {coupon.type === "percent"
                  ? `Giảm ${coupon.value}%`
                  : `Giảm ${formatCurrency(coupon.value)}`}
                {coupon.type === "percent" && coupon.maxDiscount
                  ? ` · Tối đa ${formatCurrency(coupon.maxDiscount)}`
                  : ""}
                {coupon.minOrderAmount
                  ? ` · Đơn tối thiểu ${formatCurrency(coupon.minOrderAmount)}`
                  : ""}
                {coupon.remainingUses !== null
                  ? ` · Còn ${coupon.remainingUses} lượt`
                  : ""}
              </p>
            </div>
            <Button type="button" variant="yellow" className="!h-10 w-full px-3 sm:w-auto" onClick={() => void copy(coupon.code)}>
              {copied === coupon.code ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied === coupon.code ? "Đã sao chép" : "Sao chép"}
            </Button>
          </div>
        ))}
      </div>
      {coupons.length > 3 ? (
        <button type="button" className="mt-3 font-black uppercase underline decoration-2 underline-offset-4" onClick={() => setExpanded((current) => !current)}>
          {expanded ? "Thu gọn ưu đãi" : "Xem tất cả ưu đãi"}
        </button>
      ) : null}
      <p className="sr-only" aria-live="polite">
        {copied ? `Đã sao chép mã ${copied}` : ""}
      </p>
    </section>
  );
}

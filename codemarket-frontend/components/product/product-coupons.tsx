"use client";

import { useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  TicketPercent,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";
import { productsApi } from "@/lib/products";
import { getUserFacingErrorMessage } from "@/lib/api";
import type { ProductCoupon } from "@/types/product";

export function ProductCoupons({
  productId,
  coupons,
  total = coupons.length,
}: {
  productId: string;
  coupons: ProductCoupon[];
  total?: number;
}) {
  const [expanded, setExpanded] = useState(coupons.length === 0);
  const [copied, setCopied] = useState<string | null>(null);
  const [allCoupons, setAllCoupons] = useState(coupons);
  const [page, setPage] = useState(coupons.length === 0 ? 0 : 1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(total > coupons.length);
  const [loadError, setLoadError] = useState("");
  if (!coupons.length && !total) return null;

  const visible = expanded ? allCoupons : allCoupons.slice(0, 3);

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
      window.setTimeout(() => setCopied(null), 2200);
    } catch {
      setCopied(null);
    }
  }

  async function loadMore() {
    try {
      setLoadingMore(true);
      setLoadError("");
      const result = await productsApi.couponsPage(productId, page + 1, 20);
      setAllCoupons((current) => {
        const existing = new Set(current.map((coupon) => coupon.id));
        return [
          ...current,
          ...result.items.filter((coupon) => !existing.has(coupon.id)),
        ];
      });
      setPage(result.page);
      setHasMore(result.hasNext);
    } catch (error) {
      setLoadError(
        getUserFacingErrorMessage(error, "Không thể tải thêm ưu đãi."),
      );
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <section className="mt-5 border-2 border-black bg-paper p-3 shadow-brutal-sm" aria-labelledby="product-coupon-title">
      <h2 id="product-coupon-title" className="flex items-center gap-2 text-xs font-black uppercase">
        <TicketPercent aria-hidden="true" className="h-4 w-4" /> Mã giảm giá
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
              {copied === coupon.code ? (
                <Check aria-hidden="true" className="h-4 w-4" />
              ) : (
                <Copy aria-hidden="true" className="h-4 w-4" />
              )}
              {copied === coupon.code ? "Đã sao chép" : "Sao chép"}
            </Button>
          </div>
        ))}
      </div>
      {coupons.length > 3 ? (
      <button type="button" className="mt-3 inline-flex items-center gap-1.5 font-black uppercase underline decoration-2 underline-offset-4" onClick={() => setExpanded((current) => !current)}>
        {expanded ? (
          <ChevronUp aria-hidden="true" className="h-4 w-4" />
        ) : (
          <ChevronDown aria-hidden="true" className="h-4 w-4" />
        )}
        {expanded ? "Thu gọn ưu đãi" : "Xem tất cả ưu đãi"}
      </button>
      ) : null}
      {expanded && hasMore ? (
        <Button
          type="button"
          variant="secondary"
          className="mt-3 w-full"
          disabled={loadingMore}
          onClick={() => void loadMore()}
        >
          {loadingMore ? (
            <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
          ) : (
            <ChevronDown aria-hidden="true" className="h-4 w-4" />
          )}
          {loadingMore ? "Đang tải..." : "Tải thêm ưu đãi"}
        </Button>
      ) : null}
      {loadError ? <p className="mt-2 text-sm font-bold text-red-700">{loadError}</p> : null}
      <p className="sr-only" aria-live="polite">
        {copied ? `Đã sao chép mã ${copied}` : ""}
      </p>
    </section>
  );
}

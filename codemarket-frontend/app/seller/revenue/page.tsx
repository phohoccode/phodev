"use client";

import { useEffect, useState } from "react";
import { Banknote, ReceiptText, ShoppingBag } from "lucide-react";
import { ErrorState } from "@/components/common/error-state";
import { SellerStatCard } from "@/components/seller/seller-stat-card";
import { Toast } from "@/components/ui/toast";
import { VI } from "@/lib/i18n/vi";
import { sellerApi } from "@/lib/seller";
import { formatCompactCurrency, formatCurrency } from "@/lib/utils";
import type { SellerRevenue } from "@/types/seller";

export default function SellerRevenuePage() {
  const [revenue, setRevenue] = useState<SellerRevenue | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function load() {
      setLoadError("");
      try {
        setRevenue(await sellerApi.getRevenue());
      } catch (error) {
        setLoadError(
          error instanceof Error
            ? error.message
            : VI.MESSAGES.SOMETHING_WENT_WRONG,
        );
        setMessage(
          error instanceof Error
            ? error.message
            : VI.MESSAGES.SOMETHING_WENT_WRONG,
        );
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, []);

  const maxRevenue = Math.max(
    ...(revenue?.monthlyRevenue.map((item) => item.revenue) ?? [1]),
    1,
  );

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">
          {VI.SELLER.SELLER_DASHBOARD}
        </p>
        <h1 className="mt-2 neo-page-title">{VI.NAV.REVENUE}</h1>
      </div>

      {loading ? (
        <div className="neo-card mb-6 bg-white p-6 font-black uppercase">
          {VI.DASHBOARD.LOADING_SELLER_REVENUE}
        </div>
      ) : null}
      {!loading && loadError ? (
        <ErrorState message="Không thể tải doanh thu. Vui lòng thử lại." />
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
        <SellerStatCard
          label={VI.SELLER.TOTAL_REVENUE}
          value={
            loading
              ? "Đang tải..."
              : loadError
                ? "—"
                : formatCurrency(revenue?.totalRevenue ?? 0)
          }
          tone="pink"
          icon={Banknote}
        />
        <SellerStatCard
          label={VI.SELLER.TOTAL_SALES}
          value={
            loading
              ? "Đang tải..."
              : loadError
                ? "—"
                : (revenue?.totalSales ?? 0)
          }
          tone="yellow"
          icon={ShoppingBag}
        />
        <SellerStatCard
          label={VI.SELLER.ORDER_PENDING}
          value={
            loading
              ? "Đang tải..."
              : loadError
                ? "—"
                : (revenue?.orderItemCount ?? 0)
          }
          tone="green"
          icon={ReceiptText}
        />
      </div>

      <div className="mt-6 neo-card bg-white p-5">
        <h2 className="border-b-2 border-black pb-3 neo-card-title">
          Biểu đồ hàng tháng
        </h2>
        <div className="mt-5 grid gap-3">
          {(revenue?.monthlyRevenue ?? []).map((item) => (
            <div
              key={item.month}
              className="grid min-w-0 gap-2 sm:grid-cols-[90px_minmax(0,1fr)_140px] sm:items-center"
            >
              <span
                className="truncate font-black text-black"
                title={item.month}
              >
                {item.month}
              </span>
              <div className="h-8 border-2 border-black bg-paper">
                <div
                  className="h-full border-r-2 border-black bg-acid"
                  style={{
                    width: `${Math.max(8, (item.revenue / maxRevenue) * 100)}%`,
                  }}
                />
              </div>
              <span
                className="font-black tracking-tight text-black tabular-nums"
                title={formatCurrency(item.revenue)}
              >
                {formatCompactCurrency(item.revenue)}
              </span>
            </div>
          ))}
          {!loading && !loadError && !revenue?.monthlyRevenue.length ? (
            <p className="font-semibold text-muted">
              {VI.SELLER.NO_PAID_REVENUE_YET}
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-6 neo-card bg-white p-5">
        <h2 className="border-b-2 border-black pb-3 neo-card-title">
          Sản phẩm bán chạy nhất
        </h2>
        <div className="mt-4 grid gap-3">
          {(revenue?.topProducts ?? []).map((product) => (
            <div
              key={product.productId}
              className="min-w-0 border-2 border-black bg-paper p-3 shadow-brutal-sm"
            >
              <p
                className="line-clamp-2 break-words font-black text-black"
                title={product.title}
              >
                {product.title}
              </p>
              <p
                className="truncate text-sm font-semibold text-muted"
                title={`${product.sales} lượt bán - ${formatCurrency(product.revenue)}`}
              >
                {product.sales} lượt bán - {formatCurrency(product.revenue)}
              </p>
            </div>
          ))}
          {!loading && !loadError && !revenue?.topProducts.length ? (
            <p className="font-semibold text-muted">
              {VI.SELLER.NO_BEST_SELLERS_YET}
            </p>
          ) : null}
        </div>
      </div>
      <Toast message={message} type="error" />
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Banknote, ReceiptText, ShoppingBag } from "lucide-react";
import { SellerStatCard } from "@/components/seller/seller-stat-card";
import { RevenueBarChart } from "@/components/seller/revenue-bar-chart";
import { SellerRevenueProductRanking } from "@/components/seller/seller-revenue-product-ranking";
import { Toast } from "@/components/ui/toast";
import { VI } from "@/lib/i18n/vi";
import { normalizeRevenueSeries } from "@/lib/revenue-chart";
import { sellerApi } from "@/lib/seller";
import { formatCurrency } from "@/lib/utils";
import type { SellerRevenue } from "@/types/seller";

export default function SellerRevenuePage() {
  const [revenue, setRevenue] = useState<SellerRevenue | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");
  const hasLoadedRef = useRef(false);

  const loadRevenue = useCallback(async () => {
    const initialLoad = !hasLoadedRef.current;
    if (initialLoad) setLoading(true);
    else setRefreshing(true);
    setLoadError("");

    try {
      setRevenue(await sellerApi.getRevenue());
      hasLoadedRef.current = true;
    } catch {
      const safeMessage = "Không thể tải dữ liệu doanh thu. Vui lòng thử lại.";
      setLoadError(safeMessage);
      setMessage(safeMessage);
    } finally {
      if (initialLoad) setLoading(false);
      else setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadRevenue();
  }, [loadRevenue]);

  const chartData = useMemo(
    () => normalizeRevenueSeries(revenue?.monthlyRevenue ?? []),
    [revenue?.monthlyRevenue],
  );

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">
          {VI.SELLER.SELLER_DASHBOARD}
        </p>
        <h1 className="mt-2 neo-page-title">{VI.NAV.REVENUE}</h1>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <SellerStatCard
          label={VI.SELLER.TOTAL_REVENUE}
          value={
            loading && !revenue
              ? "Đang tải..."
              : loadError && !revenue
                ? "—"
                : formatCurrency(revenue?.totalRevenue ?? 0)
          }
          tone="pink"
          icon={Banknote}
        />
        <SellerStatCard
          label={VI.SELLER.TOTAL_SALES}
          value={
            loading && !revenue
              ? "Đang tải..."
              : loadError && !revenue
                ? "—"
                : (revenue?.totalSales ?? 0)
          }
          tone="yellow"
          icon={ShoppingBag}
        />
        <SellerStatCard
          label={VI.SELLER.ORDER_PENDING}
          value={
            loading && !revenue
              ? "Đang tải..."
              : loadError && !revenue
                ? "—"
                : (revenue?.orderItemCount ?? 0)
          }
          tone="green"
          icon={ReceiptText}
        />
      </div>

      <div className="mt-6 neo-card bg-white p-5">
        <div className="flex min-w-0 flex-col justify-between gap-2 border-b-2 border-black pb-3 sm:flex-row items-start">
          <div className="min-w-0">
            <h2 className="neo-card-title">Doanh thu theo tháng</h2>
            <p className="mt-1 text-sm font-semibold text-muted">
              Doanh thu từ các đơn hàng đã thanh toán trong khoảng dữ liệu báo cáo.
            </p>
          </div>
          {chartData.length ? (
            <span className="neo-badge shrink-0 bg-paper">
              {chartData.length} tháng trong báo cáo
            </span>
          ) : null}
        </div>
        <div className="mt-5">
          <RevenueBarChart
            data={chartData}
            loading={loading}
            refreshing={refreshing}
            error={loadError || undefined}
            onRetry={() => void loadRevenue()}
          />
        </div>
      </div>

      <div className="mt-6 neo-card bg-white p-5">
        <div className="border-b-2 border-black pb-3">
          <h2 className="neo-card-title">Sản phẩm tạo doanh thu cao nhất</h2>
          <p className="mt-1 text-sm font-semibold text-muted">
            Xếp theo doanh thu từ các đơn hàng đã thanh toán, toàn thời gian.
          </p>
        </div>
        <div className="mt-4">
          <SellerRevenueProductRanking
            products={revenue?.topProducts ?? []}
            loading={loading}
            refreshing={refreshing}
            error={loadError || undefined}
            onRetry={() => void loadRevenue()}
          />
        </div>
      </div>
      <Toast message={message} type="error" />
    </div>
  );
}

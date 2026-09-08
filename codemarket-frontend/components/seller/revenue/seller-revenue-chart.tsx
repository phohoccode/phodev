"use client";

import { useMemo } from "react";
import { RevenueBarChart } from "@/components/seller/revenue-bar-chart";
import { normalizeRevenueSeries } from "@/lib/revenue-chart";
import type { SellerRevenue } from "@/types/seller";

interface SellerRevenueChartProps {
  monthlyRevenue: SellerRevenue["monthlyRevenue"];
  loading?: boolean;
  refreshing?: boolean;
  error?: string;
  onRetry?: () => void;
}

export function SellerRevenueChart({
  monthlyRevenue,
  loading = false,
  refreshing = false,
  error,
  onRetry,
}: SellerRevenueChartProps) {
  const chartData = useMemo(
    () => normalizeRevenueSeries(monthlyRevenue),
    [monthlyRevenue],
  );

  return (
    <section
      className="neo-card bg-white p-5"
      aria-labelledby="seller-revenue-chart-title"
    >
      <div className="flex min-w-0 flex-col justify-between gap-2 border-b-2 border-black pb-3 sm:flex-row items-start">
        <div className="min-w-0">
          <h2 id="seller-revenue-chart-title" className="neo-card-title">
            Doanh thu theo tháng
          </h2>
          <p className="mt-1 text-sm font-semibold text-muted">
            Doanh thu từ các đơn hàng đã thanh toán trong khoảng dữ liệu báo
            cáo.
          </p>
        </div>
        {chartData.length ? (
          <span className="neo-badge shrink-0 bg-paper">
            {chartData.length} tháng gần nhất
          </span>
        ) : null}
      </div>
      <div className="mt-5">
        <RevenueBarChart
          data={chartData}
          loading={loading}
          refreshing={refreshing}
          error={error}
          onRetry={onRetry}
        />
      </div>
    </section>
  );
}

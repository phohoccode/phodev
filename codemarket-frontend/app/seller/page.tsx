"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Banknote,
  Package,
  Plus,
  ReceiptText,
  ShoppingBag,
  Users,
} from "lucide-react";
import { buttonClassName } from "@/components/ui/button";
import { CompactProductRanking } from "@/components/product-ranking/compact-product-ranking";
import { SellerRevenueChart } from "@/components/seller/revenue/seller-revenue-chart";
import { Toast } from "@/components/ui/toast";
import { SellerStatCard } from "@/components/seller/seller-stat-card";
import { sellerApi } from "@/lib/seller";
import { formatCurrency } from "@/lib/utils";
import { VI } from "@/lib/i18n/vi";
import type { SellerRevenue } from "@/types/seller";

export default function SellerOverviewPage() {
  const [productTotal, setProductTotal] = useState(0);
  const [revenue, setRevenue] = useState<SellerRevenue | null>(null);
  const [productLoading, setProductLoading] = useState(true);
  const [revenueLoading, setRevenueLoading] = useState(true);
  const [revenueRefreshing, setRevenueRefreshing] = useState(false);
  const [productError, setProductError] = useState("");
  const [revenueError, setRevenueError] = useState("");
  const [message, setMessage] = useState("");
  const hasLoadedRevenueRef = useRef(false);

  useEffect(() => {
    async function loadProductTotal() {
      setProductLoading(true);
      setProductError("");
      try {
        const productData = await sellerApi.getProductsPage({ page: 1, limit: 1 });
        setProductTotal(productData.total);
      } catch {
        const safeMessage = "Không thể tải tổng số sản phẩm.";
        setProductError(safeMessage);
        setMessage(safeMessage);
      } finally {
        setProductLoading(false);
      }
    }

    void loadProductTotal();
  }, []);

  const loadRevenue = useCallback(async () => {
    const initialLoad = !hasLoadedRevenueRef.current;
    if (initialLoad) setRevenueLoading(true);
    else setRevenueRefreshing(true);
    setRevenueError("");

    try {
      setRevenue(await sellerApi.getRevenue());
      hasLoadedRevenueRef.current = true;
    } catch {
      const safeMessage = "Không thể tải dữ liệu doanh thu. Vui lòng thử lại.";
      setRevenueError(safeMessage);
      setMessage(safeMessage);
    } finally {
      if (initialLoad) setRevenueLoading(false);
      else setRevenueRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadRevenue();
  }, [loadRevenue]);

  return (
    <div>
      <div className="neo-panel mb-6 flex flex-col gap-4 bg-acid p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-black uppercase text-black">
            Gian hàng của tôi
          </p>
          <h1 className="mt-2 neo-page-title">{VI.SELLER.OVERVIEW}</h1>
        </div>
        <div className="flex items-center gap-3 border-2 border-black bg-white px-4 py-3 shadow-brutal-sm">
          <Users aria-hidden="true" className="h-5 w-5" />
          <div>
            <p className="text-xs font-black uppercase text-muted">
              Người theo dõi
            </p>
            <p className="text-xl font-black tabular-nums">
              {revenueLoading && !revenue
                ? "Đang tải..."
                : revenueError && !revenue
                  ? "—"
                  : (revenue?.followerCount ?? 0).toLocaleString("vi-VN")}
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SellerStatCard
          label={VI.NAV.PRODUCTS}
          value={productLoading ? "Đang tải..." : productError ? "—" : productTotal}
          tone="yellow"
          icon={Package}
        />
        <SellerStatCard
          label={VI.SELLER.SALES}
          value={
            revenueLoading && !revenue
              ? "Đang tải..."
              : revenueError && !revenue
                ? "—"
                : revenue?.totalSales ?? 0
          }
          tone="blue"
          icon={ShoppingBag}
        />
        <SellerStatCard
          label={VI.SELLER.TOTAL_REVENUE}
          value={
            revenueLoading && !revenue
              ? "Đang tải..."
              : revenueError && !revenue
                ? "—"
                : formatCurrency(revenue?.totalRevenue ?? 0)
          }
          tone="pink"
          icon={Banknote}
        />
        <SellerStatCard
          label={VI.SELLER.ORDER_PENDING}
          value={
            revenueLoading && !revenue
              ? "Đang tải..."
              : revenueError && !revenue
                ? "—"
                : revenue?.orderItemCount ?? 0
          }
          tone="green"
          icon={ReceiptText}
        />
      </div>

      <div id="revenue" className="mt-6 scroll-mt-24">
        <SellerRevenueChart
          monthlyRevenue={revenue?.monthlyRevenue ?? []}
          loading={revenueLoading && !revenue}
          refreshing={revenueRefreshing}
          error={revenueError || undefined}
          onRetry={() => void loadRevenue()}
        />
      </div>

      <div className="mt-6">
        <div className="neo-card bg-white p-5">
          <div className="flex flex-col justify-between gap-3 border-b-2 border-black pb-3 sm:flex-row sm:items-start">
            <div>
              <h2 className="neo-card-title">{VI.SELLER.TOP_PRODUCTS}</h2>
              <p className="mt-1 text-sm font-semibold text-muted">
                Xếp theo doanh thu, toàn thời gian.
              </p>
            </div>
          </div>
          <div className="mt-4">
            <CompactProductRanking
              items={(revenue?.topProducts ?? []).slice(0, 3).map((product) => ({
                id: product.productId,
                title: product.title,
                slug: product.slug,
                thumbnail: product.thumbnail,
                soldCount: product.sales,
                revenue: product.revenue,
                availability: product.isAvailable === false
                  ? "unavailable"
                  : product.status,
                isAvailable: product.isAvailable,
                href: product.isAvailable === false
                  ? null
                  : "/seller/products/" + product.productId + "/edit",
              }))}
              loading={revenueLoading && !revenue}
              refreshing={revenueRefreshing}
              error={Boolean(revenueError)}
              onRetry={() => void loadRevenue()}
              emptyTitle="Chưa có sản phẩm phát sinh doanh thu."
              emptyDescription="Dữ liệu sẽ xuất hiện khi sản phẩm của bạn có đơn hàng đã thanh toán."
              ariaLabel="Sản phẩm hàng đầu của gian hàng"
              errorMessage="Không thể tải dữ liệu sản phẩm của gian hàng."
            />
          </div>
        </div>
      </div>
      <Toast message={message} type="error" />
    </div>
  );
}

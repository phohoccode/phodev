"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ErrorState } from "@/components/common/error-state";
import {
  Banknote,
  Package,
  Plus,
  ReceiptText,
  ShoppingBag,
} from "lucide-react";
import { buttonClassName } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { SellerStatCard } from "@/components/seller/seller-stat-card";
import { sellerApi } from "@/lib/seller";
import { formatCurrency } from "@/lib/utils";
import { VI } from "@/lib/i18n/vi";
import type { SellerRevenue } from "@/types/seller";

export default function SellerOverviewPage() {
  const [productTotal, setProductTotal] = useState(0);
  const [revenue, setRevenue] = useState<SellerRevenue | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function load() {
      setLoadError("");
      try {
        const [productData, revenueData] = await Promise.all([
          sellerApi.getProductsPage({ page: 1, limit: 1 }),
          sellerApi.getRevenue(),
        ]);
        setProductTotal(productData.total);
        setRevenue(revenueData);
      } catch (error) {
        setLoadError(
          error instanceof Error
            ? error.message
            : VI.MESSAGES.CANNOT_LOAD_MARKETPLACE,
        );
        setMessage(
          error instanceof Error
            ? error.message
            : VI.MESSAGES.CANNOT_LOAD_MARKETPLACE,
        );
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, []);

  return (
    <div>
      <div className="neo-panel mb-6 bg-acid p-6">
        <p className="text-sm font-black uppercase text-black">
          Gian hàng của tôi
        </p>
        <h1 className="mt-2 neo-page-title">
          {VI.SELLER.OVERVIEW}
        </h1>
      </div>

      {loading ? (
        <div className="neo-card mb-6 bg-white p-6 font-black uppercase">
          {VI.DASHBOARD.LOADING_SELLER_DASHBOARD}
        </div>
      ) : null}
      {!loading && loadError ? (
        <ErrorState message="Không thể tải bảng điều khiển người bán. Vui lòng thử lại." />
      ) : null}

      <div className="grid gap-4 md:grid-cols-4">
        <SellerStatCard
          label={VI.NAV.PRODUCTS}
          value={loading ? "Đang tải..." : loadError ? "—" : productTotal}
          tone="yellow"
          icon={Package}
        />
        <SellerStatCard
          label={VI.SELLER.SALES}
          value={
            loading ? "Đang tải..." : loadError ? "—" : revenue?.totalSales ?? 0
          }
          tone="blue"
          icon={ShoppingBag}
        />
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
          label={VI.SELLER.ORDER_PENDING}
          value={
            loading
              ? "Đang tải..."
              : loadError
                ? "—"
                : revenue?.orderItemCount ?? 0
          }
          tone="green"
          icon={ReceiptText}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="neo-card bg-white p-5">
          <h2 className="border-b-2 border-black pb-3 neo-card-title">
            {VI.SELLER.TOP_PRODUCTS}
          </h2>
          <div className="mt-4 grid gap-3">
            {(revenue?.topProducts ?? []).map((product) => (
              <div
                key={product.productId}
                className="border-2 border-black bg-paper p-3 shadow-brutal-sm"
              >
                <p className="font-black text-black">{product.title}</p>
                <p className="text-sm font-semibold text-muted">
                  {product.sales} lượt bán - {formatCurrency(product.revenue)}
                </p>
              </div>
            ))}
            {!loading && !loadError && !revenue?.topProducts.length ? (
              <p className="font-semibold text-muted">
                {VI.SELLER.NO_PAID_SALES_YET}
              </p>
            ) : null}
          </div>
        </div>
        <div className="neo-card bg-white p-5">
          <h2 className="border-b-2 border-black pb-3 neo-card-title">
            {VI.SELLER.NEXT_ACTION}
          </h2>
          <p className="mt-4 text-sm font-semibold leading-6 text-muted">
            {VI.SELLER.CREATE_OR_UPDATE_PRODUCTS}
          </p>
          <Link
            href="/seller/products/create"
            className={buttonClassName(
              "pink",
              "mt-5 inline-flex items-center gap-2",
            )}
          >
            <Plus aria-hidden="true" className="h-5 w-5" />
            Đăng sản phẩm mới
          </Link>
        </div>
      </div>
      <Toast message={message} type="error" />
    </div>
  );
}

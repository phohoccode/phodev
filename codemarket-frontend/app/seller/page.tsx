"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Banknote, Package, Plus, ReceiptText, ShoppingBag } from "lucide-react";
import { buttonClassName } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { SellerStatCard } from "@/components/seller/seller-stat-card";
import { sellerApi } from "@/lib/seller";
import { formatCurrency } from "@/lib/utils";
import { VI } from "@/lib/i18n/vi";
import type { SellerProduct, SellerRevenue } from "@/types/seller";

export default function SellerOverviewPage() {
  const [products, setProducts] = useState<SellerProduct[]>([]);
  const [revenue, setRevenue] = useState<SellerRevenue | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const [productData, revenueData] = await Promise.all([
          sellerApi.getProducts(),
          sellerApi.getRevenue(),
        ]);
        setProducts(productData);
        setRevenue(revenueData);
      } catch (error) {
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
        <p className="text-sm font-black uppercase text-black">Gian hàng của tôi</p>
        <h1 className="mt-2 text-4xl font-black uppercase text-black">
          {VI.SELLER.OVERVIEW}
        </h1>
      </div>

      {loading ? (
        <div className="neo-card mb-6 bg-white p-6 font-black uppercase">
          {VI.DASHBOARD.LOADING_SELLER_DASHBOARD}
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-4">
        <SellerStatCard
          label={VI.NAV.PRODUCTS}
          value={products.length}
          tone="yellow"
          icon={Package}
        />
        <SellerStatCard
          label={VI.SELLER.SALES}
          value={revenue?.totalSales ?? 0}
          tone="blue"
          icon={ShoppingBag}
        />
        <SellerStatCard
          label={VI.SELLER.TOTAL_REVENUE}
          value={formatCurrency(revenue?.totalRevenue ?? 0)}
          tone="pink"
          icon={Banknote}
        />
        <SellerStatCard
          label={VI.SELLER.ORDER_PENDING}
          value={revenue?.orderItemCount ?? 0}
          tone="green"
          icon={ReceiptText}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="neo-card bg-white p-5">
          <h2 className="border-b-2 border-black pb-3 text-2xl font-black uppercase text-black">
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
            {!revenue?.topProducts.length ? (
              <p className="font-semibold text-muted">
                {VI.SELLER.NO_PAID_SALES_YET}
              </p>
            ) : null}
          </div>
        </div>
        <div className="neo-card bg-white p-5">
          <h2 className="border-b-2 border-black pb-3 text-2xl font-black uppercase text-black">
            {VI.SELLER.NEXT_ACTION}
          </h2>
          <p className="mt-4 text-sm font-semibold leading-6 text-muted">
            {VI.SELLER.CREATE_OR_UPDATE_PRODUCTS}
          </p>
          <Link
            href="/seller/products/create"
            className={buttonClassName("pink", "mt-5 inline-flex items-center gap-2")}
          >
            <Plus aria-hidden="true" className="h-5 w-5" />
            {VI.SELLER.CREATE_PRODUCT}
          </Link>
        </div>
      </div>
      <Toast message={message} type="error" />
    </div>
  );
}

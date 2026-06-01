import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductCatalog } from "@/components/product/product-catalog";
import { VI } from "@/lib/i18n/vi";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: VI.NAV.PRODUCTS,
  description:
    "Tìm kiếm, lọc và mua source code, template, plugin, dashboard và script trên CodeMarket.",
  path: "/products",
  keywords: ["sản phẩm số", "source code", "template", "plugin"],
});

export default function ProductsPage() {
  return (
    <div className="mx-auto max-w-[90rem] px-4 py-8 sm:px-6 lg:px-8">
      <div className="neo-panel mb-6 bg-acid p-6">
        <p className="text-sm font-black uppercase text-black">Marketplace</p>
        <h1 className="mt-2 text-4xl font-black uppercase leading-none text-black">
          {VI.PRODUCTS.ALL_PRODUCTS}
        </h1>
        <p className="mt-3 max-w-2xl text-sm font-bold leading-6 text-black">
          Tìm kiếm, lọc, sắp xếp và so sánh mã nguồn, mẫu giao diện, tập lệnh
          phía sau, plugin và các bộ khởi động.
        </p>
      </div>
      <Suspense
        fallback={
          <div className="neo-card bg-white p-6 font-black uppercase">
            {VI.COMMON.LOADING}
          </div>
        }
      >
        <ProductCatalog />
      </Suspense>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ProductGrid } from "@/components/product/product-grid";
import { Button } from "@/components/ui/button";
import { ShopAvatar } from "@/components/seller/shop-avatar";
import { apiRequestOrNullOnNotFound } from "@/lib/api";
import { productsApi } from "@/lib/products";
import { sellersApi } from "@/lib/sellers";
import FilterBars from "@/components/seller/filter-bars";

type SellerPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    q?: string;
    categoryId?: string;
    sortBy?: string;
    page?: string;
  }>;
};

export const dynamic = "force-dynamic";

const getSeller = cache(async function getSeller(slug: string) {
  return apiRequestOrNullOnNotFound(() => sellersApi.profile(slug));
});

export async function generateMetadata({
  params,
}: SellerPageProps): Promise<Metadata> {
  const { slug } = await params;
  const seller = await getSeller(slug);
  return { title: seller ? `Gian hàng của ${seller.shopName}` : "Gian hàng" };
}

export default async function SellerPublicPage({
  params,
  searchParams,
}: SellerPageProps) {
  const { slug } = await params;
  const query = await searchParams;
  const page = Number(query.page ?? 1);

  const [seller, products, categories] = await Promise.all([
    getSeller(slug),
    sellersApi
      .products(slug, {
        page,
        limit: 12,
        search: query.q,
        categoryId: query.categoryId,
        sortBy: query.sortBy ?? "latest",
      })
      .catch(() => null),
    productsApi.categories().catch(() => []),
  ]);

  if (!seller) notFound();

  return (
    <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      <section className="neo-panel bg-paper p-6">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <ShopAvatar
              shopName={seller.shopName}
              avatarUrl={seller.avatarUrl}
            />
            <div className="min-w-0">
              <p className="text-sm font-black uppercase text-muted">
                Gian hàng
              </p>
              <h1 className="break-words mt-2 neo-section-title lg:text-4xl">
                {seller.shopName}
              </h1>
              {seller.bio ? (
                <p className="mt-2 line-clamp-3 break-words text-sm font-semibold leading-6 text-muted">
                  {seller.bio}
                </p>
              ) : null}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <Stat label="Sản phẩm" value={seller.totalProducts} />
            <Stat label="Đánh giá" value={seller.averageRating.toFixed(1)} />
            <Stat label="Đã bán" value={seller.totalSales} />
          </div>
        </div>
      </section>

      <FilterBars query={query} categories={categories} />

      <section className="mt-6">
        {!products ? (
          <div className="neo-card bg-white p-6 font-black uppercase text-punch">
            Không thể tải thông tin người bán.
          </div>
        ) : products.items.length === 0 ? (
          <div className="neo-card bg-white p-8 text-center font-black uppercase text-muted">
            Người bán này chưa có sản phẩm nào.
          </div>
        ) : (
          <>
            <ProductGrid products={products.items} />
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {products.hasPrev ? (
                <PageLink page={products.page - 1} query={query}>
                  Trang trước
                </PageLink>
              ) : null}
              <span className="border-2 border-black bg-paper px-4 py-2 text-sm font-black shadow-brutal-sm">
                Trang {products.page}/{products.totalPages}
              </span>
              {products.hasNext ? (
                <PageLink page={products.page + 1} query={query}>
                  Trang sau
                </PageLink>
              ) : null}
            </div>
          </>
        )}
      </section>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="min-w-0 border-2 border-black bg-white p-3 shadow-brutal-sm">
      <p className="truncate text-xs font-black uppercase text-muted">
        {label}
      </p>
      <p className="text-lg font-black text-black tabular-nums sm:text-xl">{value}</p>
    </div>
  );
}

function PageLink({
  page,
  query,
  children,
}: {
  page: number;
  query: { q?: string; categoryId?: string; sortBy?: string };
  children: React.ReactNode;
}) {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.categoryId) params.set("categoryId", query.categoryId);
  if (query.sortBy) params.set("sortBy", query.sortBy);
  params.set("page", String(page));
  return (
    <Link
      href={`?${params.toString()}`}
      className="border-2 border-black bg-acid px-4 py-2 text-sm font-black uppercase shadow-brutal-sm"
    >
      {children}
    </Link>
  );
}

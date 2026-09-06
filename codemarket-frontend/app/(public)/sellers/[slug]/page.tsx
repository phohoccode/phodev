import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ProductGrid } from "@/components/product/product-grid";
import { Button } from "@/components/ui/button";
import { ShopAvatar } from "@/components/seller/shop-avatar";
import { apiRequestOrNullOnNotFound } from "@/lib/api";
import { mediaUrl } from "@/lib/constants";
import { productsApi } from "@/lib/products";
import { buildMetadata } from "@/lib/seo";
import { sellersApi } from "@/lib/sellers";
import FilterBars from "@/components/seller/filter-bars";
import type { SellerPublicProfile } from "@/types/product";
import { redirectOnMaintenance } from "@/lib/server/maintenance";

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
  return redirectOnMaintenance(
    apiRequestOrNullOnNotFound(() => sellersApi.profile(slug)),
  );
});

function sellerDescription(seller: SellerPublicProfile) {
  const fallback = `Khám phá ${seller.totalProducts} sản phẩm số từ gian hàng ${seller.shopName} trên PHODEV.STORE.`;
  const value = seller.bio?.replace(/\s+/g, " ").trim() || fallback;
  const characters = Array.from(value);

  return characters.length > 160
    ? `${characters.slice(0, 157).join("").trimEnd()}...`
    : value;
}

function positivePage(value?: string) {
  const page = Number(value ?? 1);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

export async function generateMetadata({
  params,
}: SellerPageProps): Promise<Metadata> {
  const { slug } = await params;
  const seller = await getSeller(slug);

  if (!seller) notFound();

  return buildMetadata({
    title: `Gian hàng ${seller.shopName}`,
    description: sellerDescription(seller),
    path: `/sellers/${seller.slug}`,
    image: seller.avatarUrl ? mediaUrl(seller.avatarUrl) : undefined,
    keywords: [seller.shopName, "gian hàng", "sản phẩm số", "source code"],
  });
}

export default async function SellerPublicPage({
  params,
  searchParams,
}: SellerPageProps) {
  const { slug } = await params;
  const query = await searchParams;
  const page = positivePage(query.page);
  const seller = await getSeller(slug);

  if (!seller) notFound();

  const [products, categories] = await redirectOnMaintenance(
    Promise.all([
      sellersApi.products(slug, {
        page,
        limit: 12,
        search: query.q,
        categoryId: query.categoryId,
        sortBy: query.sortBy ?? "latest",
      }),
      productsApi.categories(),
    ]),
  );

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
            <Stat
              label="Đánh giá"
              value={
                seller.averageRating === null
                  ? "Chưa có"
                  : seller.averageRating.toFixed(1)
              }
            />
            <Stat label="Đã bán" value={seller.totalSales} />
          </div>
        </div>
      </section>

      <FilterBars query={query} categories={categories} />

      <section className="mt-6">
        {products.items.length === 0 ? (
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

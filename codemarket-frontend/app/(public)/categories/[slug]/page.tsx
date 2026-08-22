import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductCatalog } from "@/components/product/product-catalog";
import { VI } from "@/lib/i18n/vi";
import {
  buildProductCatalogSearchParams,
  parseProductSearchParams,
  type ProductSearchParamRecord,
} from "@/lib/product-filters";
import { buildMetadata, noIndexMetadata } from "@/lib/seo";
import {
  getPublicCategories,
  getPublicProducts,
} from "@/lib/server/public-marketplace";

type CategoryPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<ProductSearchParamRecord>;
};

export async function generateMetadata({
  params,
}: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const category = (await getPublicCategories()).find((item) => item.slug === slug);

  if (!category) return noIndexMetadata("Không tìm thấy danh mục");

  return buildMetadata({
    title: category.name,
    description:
      category.description ??
      `Sản phẩm trong danh mục ${category.name} trên CodeMarket.`,
    path: `/categories/${slug}`,
    keywords: [category.name, "source code", "template"],
  });
}

export default async function CategoryPage({
  params,
  searchParams,
}: CategoryPageProps) {
  const { slug } = await params;
  const { filters, page } = parseProductSearchParams(await searchParams, slug);
  const [categories, products] = await Promise.all([
    getPublicCategories(),
    getPublicProducts(filters, page),
  ]);
  const category = categories.find((item) => item.slug === slug);

  if (!category) notFound();

  const catalogKey = `category:${slug}:${buildProductCatalogSearchParams(
    filters,
    page,
    false,
  )}`;

  return (
    <div className="mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">
          {VI.PRODUCTS.CATEGORY}
        </p>
        <h1 className="mt-2 neo-page-title">
          {category.name}
        </h1>
        <p className="mt-3 max-w-2xl text-sm font-bold leading-6 text-black">
          {VI.PRODUCTS.LIVE_PRODUCTS_FROM_API}
        </p>
      </div>
      <Suspense
        fallback={
          <div className="neo-card bg-white p-6 font-black uppercase">
            {VI.COMMON.LOADING}
          </div>
        }
      >
        <ProductCatalog
          key={catalogKey}
          products={products}
          categories={categories}
          initialFilters={filters}
          routeContext="category"
        />
      </Suspense>
    </div>
  );
}

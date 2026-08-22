import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductCatalog } from "@/components/product/product-catalog";
import { VI } from "@/lib/i18n/vi";
import { buildMetadata } from "@/lib/seo";

type CategoryPageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({
  params,
}: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const title = slug.replace(/-/g, " ");

  return buildMetadata({
    title,
    description: `Sản phẩm trong danh mục ${title} trên CodeMarket.`,
    path: `/categories/${slug}`,
    keywords: [title, "source code", "template"],
  });
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { slug } = await params;
  const title = slug.replace(/-/g, " ");

  return (
    <div className="mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">
          {VI.PRODUCTS.CATEGORY}
        </p>
        <h1 className="mt-2 neo-page-title">
          {title}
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
        <ProductCatalog initialCategory={slug} routeContext="category" />
      </Suspense>
    </div>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductCatalog } from "@/components/product/product-catalog";
import { VI } from "@/lib/i18n/vi";

type CategoryPageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({
  params,
}: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;

  return {
    title: slug,
    description: `Sản phẩm trong ${slug}`,
  };
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { slug } = await params;
  const title = slug.replace(/-/g, " ");

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">
          {VI.PRODUCTS.CATEGORY}
        </p>
        <h1 className="mt-2 text-4xl font-black uppercase leading-none text-black">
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
        <ProductCatalog initialCategory={slug} />
      </Suspense>
    </div>
  );
}

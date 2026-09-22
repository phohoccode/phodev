import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ArrowLeft, ArrowRight, ExternalLink, ShieldCheck, Star } from "lucide-react";
import { ProductDetailActions } from "@/components/product/product-detail-actions";
import { ProductReportButton } from "@/components/product/product-report-button";
import { PriceTag } from "@/components/product/price-tag";
import { ProductImageGallery } from "@/components/product/product-image-gallery";
import { RatingStars } from "@/components/product/rating-stars";
import { ReviewPanel } from "@/components/product/review-panel";
import { ProductCoupons } from "@/components/product/product-coupons";
import { Badge } from "@/components/ui/badge";
import { buttonClassName } from "@/components/ui/button";
import { ExpandableText } from "@/components/ui/expandable-text";
import { apiRequestOrNullOnNotFound } from "@/lib/api";
import { serializeJsonLd } from "@/lib/json-ld";
import { defaultProductFilters, productsApi } from "@/lib/products";
import { absoluteUrl, buildMetadata } from "@/lib/seo";
import { VI } from "@/lib/i18n/vi";
import type { Product } from "@/types/product";
import { sellersApi } from "@/lib/sellers";
import {
  fallbackUnlessMaintenance,
  redirectOnMaintenance,
} from "@/lib/server/maintenance";

type ProductDetailPageProps = {
  params: Promise<{ slug: string }>;
};

export const dynamic = "force-dynamic";

const getProduct = cache(async function getProduct(
  slug: string,
): Promise<Product | null> {
  return redirectOnMaintenance(
    apiRequestOrNullOnNotFound(() => productsApi.detail(slug)),
  );
});

const getSellerProfile = cache(async function getSellerProfile(slug: string) {
  return redirectOnMaintenance(
    apiRequestOrNullOnNotFound(() => sellersApi.profile(slug)),
  );
});

export async function generateMetadata({
  params,
}: ProductDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);

  if (!product) notFound();

  return buildMetadata({
    title: product.title,
    description:
      product.shortDescription ??
      product.description?.slice(0, 160) ??
      "Chi tiết sản phẩm số, mã nguồn hoặc template trên PHODEV.STORE.",
    path: `/products/${slug}`,
    image: product.image,
    keywords: [
      product.category.name,
      product.seller.shopName,
      ...product.technologies,
    ],
  });
}
export default async function ProductDetailPage({
  params,
}: ProductDetailPageProps) {
  const { slug } = await params;
  const product = await getProduct(slug);

  if (!product) notFound();

  const [sellerProfile, relatedProducts] = await Promise.all([
    getSellerProfile(product.seller.slug),
    fallbackUnlessMaintenance(
      productsApi
        .list(
          { ...defaultProductFilters, category: product.category.slug },
          1,
          3,
        )
        .then((result) =>
          result.items.filter((item) => item.id !== product.id),
        ),
      [],
    ),
  ]);
  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: product.shortDescription || product.description,
    image: product.image ? [absoluteUrl(product.image)] : undefined,
    sku: product.id,
    brand: {
      "@type": "Brand",
      name: product.seller.shopName,
    },
    offers: {
      "@type": "Offer",
      url: absoluteUrl(`/products/${product.slug}`),
      priceCurrency: "VND",
      price: product.price,
      availability: "https://schema.org/InStock",
    },
    aggregateRating:
      product.reviewCount > 0
        ? {
            "@type": "AggregateRating",
            ratingValue: product.averageRating,
            reviewCount: product.reviewCount,
          }
        : undefined,
  };

  return (
    <div className="mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(productJsonLd) }}
      />
      <Link
        href="/products"
        className="inline-flex items-center gap-2 font-black uppercase underline decoration-4 underline-offset-4"
      >
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        {VI.NAV.PRODUCTS}
      </Link>

      <section className="mt-6 grid min-w-0 gap-8 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="min-w-0">
          <div className="neo-card bg-white p-4">
            <ProductImageGallery
              images={product.images}
              title={product.title}
            />
          </div>

          <div className="neo-panel mt-6 p-6">
            <div className="flex min-w-0 flex-wrap gap-2">
              {product.technologies.map((tech) => (
                <Badge key={tech} className="max-w-full bg-white">
                  {tech}
                </Badge>
              ))}
            </div>
            <h1 className="mt-5 neo-section-title">{product.title}</h1>
            <div className="mt-5">
              <ExpandableText
                text={product.description}
                maxLines={10}
                className="text-base font-semibold leading-8 text-muted"
              />
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {[
                ["Lượt bán", product.salesCount],
                [VI.PRODUCTS.RATING, product.averageRating.toFixed(1)],
                [VI.PRODUCTS.REVIEWS, product.reviewCount],
              ].map(([label, value], index) => (
                <div
                  key={label}
                  className={
                    index === 1
                      ? "min-w-0 border-2 border-black bg-acid p-4 shadow-brutal-sm"
                      : "min-w-0 border-2 border-black bg-white p-4 shadow-brutal-sm"
                  }
                >
                  <p
                    className="truncate text-xs font-black uppercase text-muted"
                    title={String(label)}
                  >
                    {label}
                  </p>
                  <p className="mt-1 break-words text-xl font-black leading-tight text-black tabular-nums sm:text-2xl">
                    {value}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <ReviewPanel
            productId={product.id}
            initialReviews={product.reviews ?? []}
            totalReviews={product.reviewCount}
          />
        </div>

        <aside className="h-fit min-w-0 neo-card bg-white p-6 lg:sticky lg:top-24">
          <div className="flex flex-wrap gap-2">
            <Badge>{product.category.name}</Badge>
            {product.currentVersion?.version ? (
              <Badge className="bg-grass">
                Phiên bản {product.currentVersion.version}
              </Badge>
            ) : null}
          </div>
          <div className="mt-5">
            <PriceTag value={product.price} />
          </div>
          <div className="mt-4">
            <RatingStars
              rating={product.averageRating}
              reviewCount={product.reviewCount}
            />
          </div>
          <ProductCoupons
            productId={product.id}
            coupons={product.coupons ?? []}
            total={product.couponsTotal}
          />

          <div className="mt-6">
            <ProductDetailActions
              productId={product.id}
              sellerId={product.seller.id}
            />
          </div>
          <ProductReportButton productId={product.id} />

          {product.demoUrl ? (
            <Link
              href={product.demoUrl}
              target="_blank"
              className={buttonClassName("secondary", "mt-3 w-full")}
            >
              Demo
              <ExternalLink aria-hidden="true" className="h-4 w-4" />
            </Link>
          ) : null}

          <div className="mt-6 border-2 border-black bg-acid p-4 shadow-brutal-sm">
            <div className="flex items-start gap-3">
              <ShieldCheck aria-hidden="true" className="mt-0.5 h-5 w-5 flex-shrink-0 text-black" />
              <div className="min-w-0">
                <p className="break-words font-black uppercase text-black">
                  {VI.PRODUCTS.PROTECTED_DOWNLOAD}
                </p>
                <p className="mt-1 break-words text-sm font-semibold leading-6 text-left text-black">
                  {VI.PRODUCTS.PROTECTED_DOWNLOAD_DESC}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 border-t-2 border-black pt-5">
            <p className="text-xs font-black uppercase text-muted">
              {VI.PRODUCTS.SELLER}
            </p>
            <Link
              href={`/sellers/${product.seller.slug}`}
              className="mt-1 inline-flex items-center gap-1 break-words text-lg font-black text-black hover:underline sm:text-xl"
              title={product.seller.shopName}
            >
              {product.seller.shopName}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
            <p className="mt-1 text-sm font-semibold text-muted">
              <span> {sellerProfile?.totalProducts || 0} sản phẩm</span> -
              <span className="inline-flex items-center gap-0.5 ml-0.5">
                Đánh giá{" "}
                {sellerProfile?.averageRating == null
                  ? "Chưa có"
                  : `${sellerProfile.averageRating.toFixed(1)}/5`}
                <Star className="h-3.5 w-3.5 fill-amber-500 text-black" />
              </span>
            </p>
          </div>
        </aside>
      </section>

      {relatedProducts.length > 0 ? (
        <section className="mt-12">
          <h2 className="mb-5 neo-section-title">
            {VI.PRODUCTS.RELATED_PRODUCTS}
          </h2>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {relatedProducts.map((item) => (
              <Link
                key={item.id}
                href={`/products/${item.slug}`}
                className="neo-card-hover min-w-0 bg-white p-5"
              >
                <h3
                  className="line-clamp-2 break-words text-lg font-black uppercase text-black sm:text-xl"
                  title={item.title}
                >
                  {item.title}
                </h3>
                <div className="mt-2">
                  <ExpandableText
                    text={item.shortDescription ?? item.description ?? ""}
                    maxLines={4}
                    className="text-sm font-semibold leading-6 text-muted"
                  />
                </div>
                <p className="mt-4 font-black text-black">
                  {item.averageRating.toFixed(1)} / 5
                </p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Box, Code2, Plug, Star, TrendingUp } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { LoadingSkeleton } from "@/components/common/loading-skeleton";
import { Badge } from "@/components/ui/badge";
import { buttonClassName } from "@/components/ui/button";
import { ImageWithLoading } from "@/components/ui/image-with-loading";
import { HeroSearch } from "@/components/product/hero-search";
import { ProductCard } from "@/components/product/product-card";
import { defaultProductFilters, productsApi } from "@/lib/products";
import { VI } from "@/lib/i18n/vi";
import type { Category, Product } from "@/types/product";
import { cn } from "@/lib/utils";

export function HomePageClient() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [latest, setLatest] = useState<Product[]>([]);
  const [bestSellers, setBestSellers] = useState<Product[]>([]);
  const [topRated, setTopRated] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      productsApi.categories(controller.signal),
      productsApi.list(
        { ...defaultProductFilters, sort: "latest" },
        1,
        3,
        controller.signal,
      ),
      productsApi.list(
        { ...defaultProductFilters, sort: "best_selling" },
        1,
        3,
        controller.signal,
      ),
      productsApi.list(
        { ...defaultProductFilters, sort: "highest_rating" },
        1,
        3,
        controller.signal,
      ),
    ])
      .then(
        ([nextCategories, latestResult, bestSellerResult, topRatedResult]) => {
          setCategories(nextCategories);
          setLatest(latestResult.items);
          setBestSellers(bestSellerResult.items);
          setTopRated(topRatedResult.items);
          setTotal(latestResult.total);
        },
      )
      .catch((caught) => {
        if (caught instanceof Error && caught.name === "AbortError") return;
        setError(
          caught instanceof Error
            ? caught.message
            : "Không thể tải dữ liệu chợ mã nguồn",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  const featured = latest[0];
  const icons = [Code2, Box, Plug, TrendingUp];
  const colors = ["bg-acid", "bg-paper", "bg-surface", "bg-paper"];
  const averageRating = topRated.length
    ? (
        topRated.reduce((sum, product) => sum + product.averageRating, 0) /
        topRated.length
      ).toFixed(1)
    : "0.0";

  return (
    <div className="mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      <section className="grid gap-8 lg:grid-cols-[1fr_420px] lg:items-center">
        <div className="border-2 border-black bg-paper p-6 shadow-brutal-lg sm:p-8">
          <Badge className="bg-acid">Nền tảng mua bán mã nguồn</Badge>
          <h1 className="mt-5 max-w-3xl text-lg font-black uppercase leading-tight text-black sm:text-xl lg:text-2xl">
            Khởi động dự án nhanh chóng, rút ngắn thời gian phát triển từ vài
            tháng xuống còn vài giờ.
          </h1>
          <p className="mt-2 max-w-2xl text-base font-bold leading-7 text-black">
            Nền tảng giúp lập trình viên và doanh nghiệp tìm kiếm, mua bán mã
            nguồn, template và giải pháp phần mềm sẵn sàng triển khai.
          </p>
          <HeroSearch />
          <div className="mt-6 flex gap-3">
            <Link
              href="/products"
              className={`${buttonClassName("pink")} flex-1 sm:flex-none`}
            >
              {VI.PRODUCTS.BROWSE_PRODUCTS}
              <ArrowRight className="h-4 w-4" />
            </Link>

            <Link
              href="/register"
              className={`${buttonClassName("secondary")} flex-1 sm:flex-none`}
            >
              {VI.AUTH.REGISTER}
            </Link>
          </div>
        </div>

        <div className="neo-card bg-paper p-4">
          <div
            className={cn(
              "relative h-44 overflow-hidden border-2 border-black bg-white",
            )}
          >
            <ImageWithLoading
              src="/gifs/phohoccode.gif"
              alt="phohoccode"
              loading="eager"
              wrapperClassName="h-full w-full"
              className="h-full w-full object-cover"
            />
            <span className="absolute bottom-3 right-3 border-2 border-black bg-black px-2 py-1 text-xs font-black uppercase text-white">
              PHOHOCCODE
            </span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {[
              { label: "Sản phẩm số", value: total },
              { label: VI.NAV.CATEGORIES, value: categories.length },
              { label: "Đánh giá TB", value: `${averageRating}/5` },
            ].map((item, index) => (
              <div
                key={item.label}
                className={
                  index === 1
                    ? "border-2 border-black bg-acid p-3"
                    : "border-2 border-black bg-white p-3"
                }
              >
                <p className="text-lg font-black text-black sm:text-xl">
                  {item.value}
                </p>
                <p className="mt-1 text-xs font-bold uppercase text-muted">
                  {item.label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {error ? (
        <div className="mt-8">
          <ErrorState message={error} />
        </div>
      ) : null}
      {loading ? (
        <div className="mt-8">
          <LoadingSkeleton />
        </div>
      ) : null}

      {!loading && !error ? (
        <>
          <section className="mt-12">
            <div className="mb-5 flex items-end justify-between gap-4">
              <div>
                <p className="text-sm font-black uppercase text-black">
                  Danh mục nổi bật
                </p>
                <h2 className="mt-1 text-lg font-black uppercase text-black sm:text-2xl lg:text-3xl">
                  Chọn loại dự án bạn muốn xây dựng
                </h2>
              </div>
              <Link
                href="/products"
                className="font-black whitespace-nowrap uppercase underline decoration-4 underline-offset-4"
              >
                Xem thêm
              </Link>
            </div>
            {categories.length ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {categories.slice(0, 8).map((category, index) => {
                  const Icon = icons[index % icons.length];
                  return (
                    <Link
                      key={category.id}
                      href={`/categories/${category.slug}`}
                      className="neo-card-hover p-5"
                    >
                      <span
                        className={`grid h-12 w-12 place-items-center border-2 border-black ${colors[index % colors.length]} shadow-brutal-sm`}
                      >
                        <Icon className="h-6 w-6" />
                      </span>
                      <h3 className="mt-4 text-lg font-black uppercase text-black sm:text-xl">
                        {category.name}
                      </h3>
                      <p className="mt-2 text-sm font-semibold leading-6 text-muted">
                        {category.description}
                      </p>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                title={VI.EMPTY_STATES.NO_DATA}
                description="Backend chưa có danh mục hoạt động nào."
              />
            )}
          </section>

          <ProductSection title={VI.PRODUCTS.LATEST} products={latest} />
          <section className="mt-12 grid gap-8 lg:grid-cols-2">
            <ProductSection
              title={VI.PRODUCTS.BEST_SELLING}
              products={bestSellers}
              compact
            />
            <ProductSection
              title={VI.PRODUCTS.TOP_RATED}
              products={topRated}
              compact
            />
          </section>
        </>
      ) : null}
    </div>
  );
}

function ProductSection({
  title,
  products,
  compact,
}: {
  title: string;
  products: Product[];
  compact?: boolean;
}) {
  return (
    <section className={compact ? "" : "mt-12"}>
      <div className="mb-5 flex items-center justify-between gap-4 border-b-2 border-black pb-3">
        <h2 className="neo-section-title">{title}</h2>
        {!compact ? <Star className="h-8 w-8 fill-acid text-black" /> : null}
      </div>
      {products.length ? (
        <div
          className={
            compact ? "grid gap-4" : "grid gap-5 md:grid-cols-2 lg:grid-cols-3"
          }
        >
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <EmptyState
          title={VI.EMPTY_STATES.NO_PRODUCTS}
          description={VI.EMPTY_STATES.NO_DATA}
        />
      )}
    </section>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { LoadingSkeleton } from "@/components/common/loading-skeleton";
import { Button } from "@/components/ui/button";
import { SORT_OPTIONS } from "@/lib/constants";
import {
  buildProductCatalogSearchParams,
  parseProductSearchParams,
  productFiltersEqual,
  PRODUCT_PAGE_SIZE,
} from "@/lib/product-filters";
import { productsApi } from "@/lib/products";
import { buildTechnologyOptions } from "@/lib/technology";
import type {
  Category,
  PaginatedProducts,
  Product,
  ProductFilters,
} from "@/types/product";
import { CategoryTabs } from "./category-tabs";
import { FilterSidebar } from "./filter-sidebar";
import { ProductGrid } from "./product-grid";
import { SearchBar } from "./search-bar";

const DEFAULT_TECHNOLOGIES = [
  "Next.js",
  "React",
  "TypeScript",
  "Tailwind CSS",
  "NestJS",
  "Node.js",
  "Prisma",
  "MySQL",
  "Laravel",
  "Vue",
  "Nuxt",
  "PHP",
];

interface ProductCatalogProps {
  products: PaginatedProducts;
  categories: Category[];
  initialFilters: ProductFilters;
  routeContext?: "products" | "category";
}

export function ProductCatalog({
  products: initialProducts,
  categories,
  initialFilters,
  routeContext = "products",
}: ProductCatalogProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsString = searchParams.toString();
  const initialProductItemsRef = useRef(initialProducts.items);
  const isApplyingUrlStateRef = useRef(false);
  const skipInitialProductFetchRef = useRef(true);
  const skipNextProductFetchRef = useRef(false);
  const [page, setPage] = useState(initialProducts.page);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [products, setProducts] = useState<Product[]>(initialProducts.items);
  const [total, setTotal] = useState(initialProducts.total);
  const [totalPages, setTotalPages] = useState(initialProducts.totalPages);
  const [filters, setFilters] = useState<ProductFilters>(initialFilters);
  const [keywordDraft, setKeywordDraft] = useState(filters.keyword);
  const [priceDraft, setPriceDraft] = useState({
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
  });
  const urlStateRef = useRef({ filters, keywordDraft, page, priceDraft });
  urlStateRef.current = { filters, keywordDraft, page, priceDraft };

  const technologies = useMemo(
    () => {
      const fromInitialProducts = initialProductItemsRef.current.flatMap(
        (product) => product.technologies,
      );
      return buildTechnologyOptions([...DEFAULT_TECHNOLOGIES, ...fromInitialProducts]);
    },
    [],
  );

  useEffect(() => {
    const nextState = parseProductSearchParams(
      new URLSearchParams(searchParamsString),
      routeContext === "category" ? initialFilters.category : undefined,
    );
    const nextFilters = nextState.filters;
    const nextPage = nextState.page;
    const current = urlStateRef.current;
    const filtersChanged = !productFiltersEqual(current.filters, nextFilters);
    const keywordDraftChanged = current.keywordDraft !== nextFilters.keyword;
    const priceDraftChanged =
      current.priceDraft.minPrice !== nextFilters.minPrice ||
      current.priceDraft.maxPrice !== nextFilters.maxPrice;

    if (
      !filtersChanged &&
      !keywordDraftChanged &&
      !priceDraftChanged &&
      current.page === nextPage
    ) {
      return;
    }

    isApplyingUrlStateRef.current = true;
    if (filtersChanged) setFilters(nextFilters);
    if (keywordDraftChanged) setKeywordDraft(nextFilters.keyword);
    if (priceDraftChanged) {
      setPriceDraft({
        minPrice: nextFilters.minPrice,
        maxPrice: nextFilters.maxPrice,
      });
    }
    if (current.page !== nextPage) setPage(nextPage);
  }, [initialFilters.category, routeContext, searchParamsString]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((current) => {
        if (current.keyword === keywordDraft) return current;
        setPage(1);
        return { ...current, keyword: keywordDraft };
      });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [keywordDraft]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((current) => {
        if (
          current.minPrice === priceDraft.minPrice &&
          current.maxPrice === priceDraft.maxPrice
        ) {
          return current;
        }
        setPage(1);
        return {
          ...current,
          minPrice: priceDraft.minPrice,
          maxPrice: priceDraft.maxPrice,
        };
      });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [priceDraft.maxPrice, priceDraft.minPrice]);

  useEffect(() => {
    if (isApplyingUrlStateRef.current) {
      isApplyingUrlStateRef.current = false;
      return;
    }

    const nextSearchParams = buildProductCatalogSearchParams(
      filters,
      page,
      routeContext === "products",
    );
    const nextPathname =
      routeContext === "category" && filters.category !== "all"
        ? `/categories/${encodeURIComponent(filters.category)}`
        : "/products";
    if (pathname === nextPathname && searchParamsString === nextSearchParams) {
      return;
    }

    const nextUrl = `${nextPathname}${nextSearchParams ? `?${nextSearchParams}` : ""}`;
    if (pathname !== nextPathname) {
      skipNextProductFetchRef.current = true;
      router.replace(nextUrl, { scroll: false });
      return;
    }

    window.history.replaceState(window.history.state, "", nextUrl);
  }, [
    filters.keyword,
    filters.category,
    filters.technology,
    filters.minPrice,
    filters.maxPrice,
    filters.rating,
    filters.sort,
    page,
    pathname,
    routeContext,
    router,
    searchParamsString,
  ]);

  useEffect(() => {
    if (skipInitialProductFetchRef.current) {
      skipInitialProductFetchRef.current = false;
      return;
    }
    if (skipNextProductFetchRef.current) {
      skipNextProductFetchRef.current = false;
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);
    setError("");
    productsApi
      .list(filters, page, PRODUCT_PAGE_SIZE, controller.signal)
      .then((result) => {
        setProducts(result.items);
        setTotal(result.total);
        setTotalPages(result.totalPages);
      })
      .catch((caught) => {
        if (caught instanceof Error && caught.name === "AbortError") return;
        setError(
          caught instanceof Error ? caught.message : "Không thể tải sản phẩm",
        );
        setProducts([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [
    filters.keyword,
    filters.category,
    filters.technology,
    filters.minPrice,
    filters.maxPrice,
    filters.rating,
    filters.sort,
    page,
  ]);

  const updateFilters = useCallback((nextFilters: ProductFilters) => {
    setFilters(nextFilters);
    setKeywordDraft(nextFilters.keyword);
    setPriceDraft({
      minPrice: nextFilters.minPrice,
      maxPrice: nextFilters.maxPrice,
    });
    setPage(1);
  }, []);

  const updatePriceDraft = useCallback(
    (nextPrice: Pick<ProductFilters, "minPrice" | "maxPrice">) => {
      setPriceDraft(nextPrice);
    },
    [],
  );

  const updateKeywordDraft = useCallback((value: string) => {
    setKeywordDraft(value);
  }, []);

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <FilterSidebar
        categories={categories}
        technologies={technologies}
        filters={filters}
        priceDraft={priceDraft}
        onChange={updateFilters}
        onPriceDraftChange={updatePriceDraft}
      />

      <section className="min-w-0">
        <div className="neo-panel p-4">
          <div className="grid gap-3 md:grid-cols-[1fr_220px]">
            <SearchBar value={keywordDraft} onChange={updateKeywordDraft} />
            <select
              value={filters.sort}
              onChange={(event) =>
                updateFilters({
                  ...filters,
                  sort: event.target.value as ProductFilters["sort"],
                })
              }
              className="neo-select !h-14"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-4">
            <CategoryTabs
              categories={categories}
              filters={filters}
              onChange={updateFilters}
            />
          </div>
        </div>

        <div className="mt-5">
          {error ? <ErrorState message={error} /> : null}
          {isLoading ? <LoadingSkeleton /> : null}
          {!error && !isLoading && products.length > 0 ? (
            <ProductGrid products={products} />
          ) : null}
          {!error && !isLoading && products.length === 0 ? (
            <EmptyState title="Không tìm thấy sản phẩm phù hợp với bộ lọc." />
          ) : null}
        </div>

        <div className="neo-panel mt-6 flex items-center justify-between gap-3 p-3">
          <p className="text-sm font-black text-black">
            {products.length}/{total} sản phẩm
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              aria-label="Trang truoc"
              className="w-12 px-0"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="border-2 border-black bg-white px-3 py-3 text-sm font-black text-black shadow-brutal-sm">
              {page}/{totalPages}
            </span>
            <Button
              type="button"
              variant="secondary"
              disabled={page >= totalPages}
              onClick={() =>
                setPage((current) => Math.min(totalPages, current + 1))
              }
              aria-label="Trang sau"
              className="w-12 px-0"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { LoadingSkeleton } from "@/components/common/loading-skeleton";
import { Button } from "@/components/ui/button";
import { SORT_OPTIONS } from "@/lib/constants";
import { defaultProductFilters, productsApi } from "@/lib/products";
import { buildTechnologyOptions, normalizeTechnology } from "@/lib/technology";
import type { Category, Product, ProductFilters } from "@/types/product";
import { CategoryTabs } from "./category-tabs";
import { FilterSidebar } from "./filter-sidebar";
import { ProductGrid } from "./product-grid";
import { SearchBar } from "./search-bar";

const PAGE_SIZE = 6;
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
  products?: Product[];
  categories?: Category[];
  initialCategory?: string;
  routeContext?: "products" | "category";
}

function readFilters(
  searchParams: URLSearchParams,
  initialCategory: string,
  routeContext: "products" | "category",
): ProductFilters {
  return {
    ...defaultProductFilters,
    keyword: searchParams.get("q") ?? defaultProductFilters.keyword,
    category:
      routeContext === "category"
        ? initialCategory
        : searchParams.get("category") ?? initialCategory,
    technology:
      searchParams.get("technology") && searchParams.get("technology") !== "all"
        ? normalizeTechnology(searchParams.get("technology") ?? "")
        : defaultProductFilters.technology,
    minPrice: searchParams.get("minPrice") ?? defaultProductFilters.minPrice,
    maxPrice: searchParams.get("maxPrice") ?? defaultProductFilters.maxPrice,
    rating: searchParams.get("rating") ?? defaultProductFilters.rating,
    sort: (searchParams.get("sort") as ProductFilters["sort"]) ?? defaultProductFilters.sort,
  };
}

function readPage(searchParams: URLSearchParams) {
  const value = Number(searchParams.get("page") ?? 1);
  return Number.isInteger(value) && value > 0 ? value : 1;
}

function filtersEqual(left: ProductFilters, right: ProductFilters) {
  return (
    left.keyword === right.keyword &&
    left.category === right.category &&
    left.technology === right.technology &&
    left.minPrice === right.minPrice &&
    left.maxPrice === right.maxPrice &&
    left.rating === right.rating &&
    left.sort === right.sort
  );
}

export function ProductCatalog({
  products: fallbackProducts = [],
  categories: fallbackCategories = [],
  initialCategory = "all",
  routeContext = "products",
}: ProductCatalogProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsString = searchParams.toString();
  const fallbackCategoriesRef = useRef(fallbackCategories);
  const fallbackProductsRef = useRef(fallbackProducts);
  const isApplyingUrlStateRef = useRef(false);
  const [page, setPage] = useState(() => readPage(searchParams));
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [products, setProducts] = useState<Product[]>(fallbackProducts);
  const [categories, setCategories] = useState<Category[]>(fallbackCategories);
  const [total, setTotal] = useState(fallbackProducts.length);
  const [totalPages, setTotalPages] = useState(
    Math.max(1, Math.ceil(fallbackProducts.length / PAGE_SIZE)),
  );
  const [filters, setFilters] = useState<ProductFilters>(() =>
    readFilters(searchParams, initialCategory, routeContext),
  );
  const [keywordDraft, setKeywordDraft] = useState(filters.keyword);
  const [priceDraft, setPriceDraft] = useState({
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
  });
  const urlStateRef = useRef({ filters, keywordDraft, page, priceDraft });
  urlStateRef.current = { filters, keywordDraft, page, priceDraft };

  const technologies = useMemo(
    () => {
      const fromInitialProducts = fallbackProductsRef.current.flatMap(
        (product) => product.technologies,
      );
      return buildTechnologyOptions([...DEFAULT_TECHNOLOGIES, ...fromInitialProducts]);
    },
    [],
  );

  useEffect(() => {
    const params = new URLSearchParams(searchParamsString);
    const nextFilters = readFilters(params, initialCategory, routeContext);
    const nextPage = readPage(params);
    const current = urlStateRef.current;
    const filtersChanged = !filtersEqual(current.filters, nextFilters);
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
  }, [initialCategory, routeContext, searchParamsString]);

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

    const params = new URLSearchParams();
    if (filters.keyword) params.set("q", filters.keyword);
    if (routeContext === "products" && filters.category !== "all") {
      params.set("category", filters.category);
    }
    if (filters.technology !== "all")
      params.set("technology", filters.technology);
    if (filters.minPrice) params.set("minPrice", filters.minPrice);
    if (filters.maxPrice) params.set("maxPrice", filters.maxPrice);
    if (filters.rating) params.set("rating", filters.rating);
    if (filters.sort !== "latest") params.set("sort", filters.sort);
    if (page > 1) params.set("page", String(page));
    const nextPathname =
      routeContext === "category" && filters.category !== "all"
        ? `/categories/${encodeURIComponent(filters.category)}`
        : "/products";
    const nextSearchParams = params.toString();

    if (pathname === nextPathname && searchParamsString === nextSearchParams) {
      return;
    }

    router.replace(`${nextPathname}${nextSearchParams ? `?${nextSearchParams}` : ""}`, {
      scroll: false,
    });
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
    const controller = new AbortController();
    productsApi
      .categories(controller.signal)
      .then((nextCategories) => {
        if (nextCategories.length) setCategories(nextCategories);
      })
      .catch((caught) => {
        if (caught instanceof Error && caught.name === "AbortError") return;
        setCategories(fallbackCategoriesRef.current);
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError("");
    productsApi
      .list(filters, page, PAGE_SIZE, controller.signal)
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

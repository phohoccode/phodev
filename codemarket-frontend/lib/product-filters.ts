import { normalizeTechnology } from "@/lib/technology";
import type { ProductFilters } from "@/types/product";

export const PRODUCT_PAGE_SIZE = 6;

const PRODUCT_SORTS: readonly ProductFilters["sort"][] = [
  "latest",
  "price_asc",
  "price_desc",
  "best_selling",
  "highest_rating",
  "most_reviewed",
];

export const defaultProductFilters: ProductFilters = {
  keyword: "",
  category: "all",
  technology: "all",
  minPrice: "",
  maxPrice: "",
  rating: "",
  sort: "latest",
};

export type ProductSearchParamRecord = Record<
  string,
  string | string[] | undefined
>;

type ProductSearchParamSource =
  | Pick<URLSearchParams, "get">
  | ProductSearchParamRecord;

export interface ParsedProductSearchParams {
  filters: ProductFilters;
  page: number;
}

function readParam(source: ProductSearchParamSource, name: string) {
  const getter = (source as { get?: unknown }).get;
  if (typeof getter === "function") {
    return (source as Pick<URLSearchParams, "get">).get(name);
  }

  const value = (source as ProductSearchParamRecord)[name];
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

function normalizePrice(value: string | null) {
  const normalized = value?.trim() ?? "";
  if (!normalized) return "";
  const amount = Number(normalized);
  return Number.isFinite(amount) && amount >= 0 ? normalized : "";
}

function normalizeRating(value: string | null) {
  return value && ["1", "2", "3", "4", "5"].includes(value) ? value : "";
}

function isProductSort(value: string | null): value is ProductFilters["sort"] {
  return Boolean(value && PRODUCT_SORTS.includes(value as ProductFilters["sort"]));
}

export function parseProductSearchParams(
  source: ProductSearchParamSource,
  routeCategory?: string,
): ParsedProductSearchParams {
  const rawPage = Number(readParam(source, "page") ?? 1);
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const rawTechnology = readParam(source, "technology");
  const technology =
    rawTechnology && rawTechnology !== "all"
      ? normalizeTechnology(rawTechnology)
      : "all";
  const rawSort = readParam(source, "sort");
  const queryCategory = readParam(source, "category")?.trim();

  return {
    page,
    filters: {
      ...defaultProductFilters,
      keyword: readParam(source, "q") ?? "",
      category: routeCategory?.trim() || queryCategory || "all",
      technology: technology || "all",
      minPrice: normalizePrice(readParam(source, "minPrice")),
      maxPrice: normalizePrice(readParam(source, "maxPrice")),
      rating: normalizeRating(readParam(source, "rating")),
      sort: isProductSort(rawSort) ? rawSort : "latest",
    },
  };
}

export function productFiltersEqual(
  left: ProductFilters,
  right: ProductFilters,
) {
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

export function buildProductListQuery(
  filters: ProductFilters,
  page: number,
  limit = PRODUCT_PAGE_SIZE,
) {
  const params = new URLSearchParams();
  if (filters.keyword) params.set("q", filters.keyword);
  if (filters.category !== "all") params.set("category", filters.category);
  if (filters.technology !== "all") {
    params.set("technology", filters.technology);
  }
  if (filters.minPrice) params.set("minPrice", filters.minPrice);
  if (filters.maxPrice) params.set("maxPrice", filters.maxPrice);
  if (filters.rating) params.set("rating", filters.rating);
  params.set("sort", filters.sort);
  params.set("page", String(page));
  params.set("limit", String(limit));
  return params.toString();
}

export function buildProductCatalogSearchParams(
  filters: ProductFilters,
  page: number,
  includeCategory: boolean,
) {
  const params = new URLSearchParams();
  if (filters.keyword) params.set("q", filters.keyword);
  if (includeCategory && filters.category !== "all") {
    params.set("category", filters.category);
  }
  if (filters.technology !== "all") {
    params.set("technology", filters.technology);
  }
  if (filters.minPrice) params.set("minPrice", filters.minPrice);
  if (filters.maxPrice) params.set("maxPrice", filters.maxPrice);
  if (filters.rating) params.set("rating", filters.rating);
  if (filters.sort !== "latest") params.set("sort", filters.sort);
  if (page > 1) params.set("page", String(page));
  return params.toString();
}

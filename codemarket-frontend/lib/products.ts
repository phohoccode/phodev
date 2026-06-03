import type {
  Category,
  PaginatedProducts,
  Product,
  ProductFilters,
  ProductReview,
} from "@/types/product";
import { apiRequest } from "./api";

export const defaultProductFilters: ProductFilters = {
  keyword: "",
  category: "all",
  technology: "all",
  minPrice: "",
  maxPrice: "",
  rating: "",
  sort: "latest",
};

function qs(params: Record<string, string | number | undefined>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "" && value !== "all")
      search.set(key, String(value));
  });
  const value = search.toString();
  return value ? `?${value}` : "";
}

export const productsApi = {
  list(filters: ProductFilters, page: number, limit = 6, signal?: AbortSignal) {
    return apiRequest<PaginatedProducts>(
      `/products${qs({
        q: filters.keyword,
        category: filters.category,
        technology: filters.technology,
        minPrice: filters.minPrice,
        maxPrice: filters.maxPrice,
        rating: filters.rating,
        sort: filters.sort,
        page,
        limit,
      })}`,
      { signal },
    );
  },
  categories(signal?: AbortSignal) {
    return apiRequest<Category[]>("/products/categories", { signal });
  },
  detail(slug: string) {
    return apiRequest<Product>(`/products/${slug}`);
  },
  reviews(productId: string) {
    return apiRequest<ProductReview[]>(`/products/${productId}/reviews`);
  },
  eligibility(productId: string) {
    return apiRequest<{
      canReview: boolean;
      hasPurchased: boolean;
      hasReviewed: boolean;
    }>(`/products/${productId}/reviews/eligibility`);
  },
  createReview(
    productId: string,
    payload: { rating: number; content?: string },
  ) {
    return apiRequest<ProductReview>(`/products/${productId}/reviews`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};

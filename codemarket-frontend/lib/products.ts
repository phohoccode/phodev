import type {
  Category,
  PaginatedProductSearchResults,
  PaginatedProducts,
  Product,
  ProductFilters,
  ProductReview,
  ProductCoupon,
} from "@/types/product";
import { apiRequest } from "./api";
import { buildProductListQuery } from "./product-filters";
import type { PageResult } from "@/types/admin";

export { defaultProductFilters } from "./product-filters";

export const productsApi = {
  list(filters: ProductFilters, page: number, limit = 6, signal?: AbortSignal) {
    return apiRequest<PaginatedProducts>(
      `/products?${buildProductListQuery(filters, page, limit)}`,
      { signal },
    );
  },
  categories(signal?: AbortSignal) {
    return apiRequest<Category[]>("/products/categories", { signal });
  },
  quickSearch(
    keyword: string,
    limit = 6,
    signal?: AbortSignal,
  ) {
    const params = new URLSearchParams({
      q: keyword.trim(),
      compact: "true",
      page: "1",
      limit: String(limit),
      sort: "latest",
    });
    return apiRequest<PaginatedProductSearchResults>(
      `/products?${params.toString()}`,
      { signal },
    );
  },
  detail(slug: string) {
    return apiRequest<Product>(`/products/${slug}`);
  },
  reviews(productId: string) {
    return apiRequest<ProductReview[]>(`/products/${productId}/reviews`);
  },
  reviewsPage(productId: string, page = 1, limit = 20) {
    return apiRequest<PageResult<ProductReview>>(
      `/products/${productId}/reviews/page?page=${page}&limit=${limit}`,
    );
  },
  couponsPage(productId: string, page = 1, limit = 20) {
    return apiRequest<PageResult<ProductCoupon>>(
      `/products/${productId}/coupons/page?page=${page}&limit=${limit}`,
    );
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

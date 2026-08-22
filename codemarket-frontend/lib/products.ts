import type {
  Category,
  PaginatedProducts,
  Product,
  ProductFilters,
  ProductReview,
} from "@/types/product";
import { apiRequest } from "./api";
import { buildProductListQuery } from "./product-filters";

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

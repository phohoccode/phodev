import type {
  PaginatedProducts,
  SellerFollowState,
  SellerPublicProfile,
} from "@/types/product";
import { apiRequest } from "./api";

function qs(params: Record<string, string | number | undefined>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "" && value !== "all")
      search.set(key, String(value));
  });
  const value = search.toString();
  return value ? `?${value}` : "";
}

export const sellersApi = {
  profile(slug: string) {
    return apiRequest<SellerPublicProfile>(`/sellers/${slug}`);
  },
  followState(sellerId: string) {
    return apiRequest<SellerFollowState>(
      `/sellers/${encodeURIComponent(sellerId)}/follow`,
    );
  },
  follow(sellerId: string) {
    return apiRequest<SellerFollowState>(
      `/sellers/${encodeURIComponent(sellerId)}/follow`,
      { method: "POST" },
    );
  },
  unfollow(sellerId: string) {
    return apiRequest<SellerFollowState>(
      `/sellers/${encodeURIComponent(sellerId)}/follow`,
      { method: "DELETE" },
    );
  },
  products(
    slug: string,
    params: {
      page?: number;
      limit?: number;
      search?: string;
      categoryId?: string;
      sortBy?: string;
      sortOrder?: string;
    } = {},
  ) {
    return apiRequest<PaginatedProducts>(
      `/sellers/${slug}/products${qs(params)}`,
    );
  },
};

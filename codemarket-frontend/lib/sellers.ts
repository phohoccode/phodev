import type { PaginatedProducts, SellerPublicProfile } from "@/types/product";
import type {
  FollowedShopsPage,
  SellerFollowState,
  ShopFollowPreferences,
} from "@/types/shop-follow";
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
  updateFollowPreferences(
    sellerId: string,
    preferences: Partial<ShopFollowPreferences>,
  ) {
    return apiRequest<SellerFollowState>(
      `/sellers/${encodeURIComponent(sellerId)}/follow`,
      {
        method: "PATCH",
        body: JSON.stringify(preferences),
      },
    );
  },
  following(params: { cursor?: string; limit?: number; q?: string } = {}) {
    return apiRequest<FollowedShopsPage>(`/sellers/following${qs(params)}`);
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

export const shopFollowEmailApi = {
  previewUnsubscribe(token: string) {
    return apiRequest<
      | { valid: false }
      | { valid: true; shopName: string; emailEnabled: boolean }
    >(`/shop-follow-email/unsubscribe?token=${encodeURIComponent(token)}`, {
      skipMaintenanceRedirect: true,
    });
  },
  unsubscribe(token: string) {
    return apiRequest<
      | { success: false; code: "TOKEN_INVALID" }
      | { success: true; shopName: string; message: string }
    >("/shop-follow-email/unsubscribe", {
      method: "POST",
      body: JSON.stringify({ token }),
      skipMaintenanceRedirect: true,
    });
  },
};

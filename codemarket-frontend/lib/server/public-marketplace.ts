import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getUserFacingApiMessage } from "@/lib/api";
import {
  getMaintenanceErrorContext,
  isMaintenanceErrorResponse,
} from "@/lib/maintenance-paths";
import { getInternalApiBaseUrl } from "@/lib/server/internal-api-url";
import { buildProductListQuery } from "@/lib/product-filters";
import type {
  Category,
  PaginatedProducts,
  ProductFilters,
} from "@/types/product";
import type {
  SellerRankingPeriod,
  SellerRankingResponse,
} from "@/types/seller-ranking";

export class PublicMarketplaceApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "PublicMarketplaceApiError";
  }
}

async function publicMarketplaceRequest<T>(endpoint: string): Promise<T> {
  const response = await fetch(`${getInternalApiBaseUrl()}${endpoint}`, {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  const payload: unknown = await response.json().catch(() => undefined);

  if (!response.ok) {
    if (
      isMaintenanceErrorResponse(response.status, payload) &&
      getMaintenanceErrorContext(payload)?.mode === "HARD"
    ) {
      redirect("/maintenance");
    }
    throw new PublicMarketplaceApiError(
      getUserFacingApiMessage(
        response.status,
        payload,
        "Không thể tải dữ liệu cửa hàng. Vui lòng thử lại sau.",
      ),
      response.status,
    );
  }

  if (payload === undefined) {
    throw new PublicMarketplaceApiError(
      "Dữ liệu cửa hàng chưa sẵn sàng. Vui lòng thử lại sau.",
      502,
    );
  }

  return payload as T;
}

export const getPublicCategories = cache(function getPublicCategories() {
  return publicMarketplaceRequest<Category[]>("/products/categories");
});

export function getPublicProducts(
  filters: ProductFilters,
  page: number,
  limit?: number,
) {
  const query = buildProductListQuery(filters, page, limit);
  return publicMarketplaceRequest<PaginatedProducts>(`/products?${query}`);
}

export function getPublicSellerRanking(
  period: SellerRankingPeriod = "month",
  limit = 50,
) {
  const params = new URLSearchParams({ period, limit: String(limit) });
  return publicMarketplaceRequest<SellerRankingResponse>(
    `/sellers/ranking?${params.toString()}`,
  );
}

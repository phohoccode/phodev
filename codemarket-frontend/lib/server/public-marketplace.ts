import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { API_BASE_URL } from "@/lib/constants";
import {
  getMaintenanceErrorContext,
  isMaintenanceErrorResponse,
} from "@/lib/maintenance-paths";
import { buildProductListQuery } from "@/lib/product-filters";
import type {
  Category,
  PaginatedProducts,
  ProductFilters,
} from "@/types/product";

export class PublicMarketplaceApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "PublicMarketplaceApiError";
  }
}

function responseMessage(payload: unknown) {
  if (!payload || typeof payload !== "object") return null;
  const message = (payload as Record<string, unknown>).message;
  if (typeof message === "string") return message;
  if (Array.isArray(message) && message.every((item) => typeof item === "string")) {
    return message.join(", ");
  }
  return null;
}

async function publicMarketplaceRequest<T>(endpoint: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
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
      responseMessage(payload) ?? "Public marketplace request failed",
      response.status,
    );
  }

  if (payload === undefined) {
    throw new PublicMarketplaceApiError(
      "Public marketplace returned an invalid response",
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

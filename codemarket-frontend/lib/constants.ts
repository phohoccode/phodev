import { VI } from "./i18n/vi";

export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME ?? "CodeMarket";
export const SITE_NAME =
  process.env.NEXT_PUBLIC_SITE_NAME ?? process.env.NEXT_PUBLIC_APP_NAME ?? "CodeMarket";
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? "http://localhost:3000";
export const DEFAULT_OG_IMAGE =
  process.env.NEXT_PUBLIC_DEFAULT_OG_IMAGE ?? "/images/android-chrome-512x512.png";
export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";
export const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, "").replace(/\/$/, "");
export const MIN_PRODUCT_PRICE = Number(
  process.env.NEXT_PUBLIC_MIN_PRODUCT_PRICE ?? 10_000,
);
export const MAX_PRODUCT_PRICE = Number(
  process.env.NEXT_PUBLIC_MAX_PRODUCT_PRICE ?? 50_000_000,
);
export const MAX_SOURCE_FILE_SIZE_MB = Number(
  process.env.NEXT_PUBLIC_MAX_SOURCE_FILE_SIZE_MB ?? 50,
);
export const MAX_IMAGE_SIZE_MB = Number(
  process.env.NEXT_PUBLIC_MAX_IMAGE_SIZE_MB ?? 2,
);

export function mediaUrl(value?: string | null) {
  if (!value) return "";
  if (value.startsWith("http://") || value.startsWith("https://")) return value;
  if (value.startsWith("/placeholder") || value.startsWith("/images/")) return value;
  return `${API_ORIGIN}${value.startsWith("/") ? value : `/${value}`}`;
}

export const SORT_OPTIONS = [
  { value: "latest", label: VI.PRODUCTS.LATEST },
  { value: "best_selling", label: VI.PRODUCTS.BEST_SELLING },
  { value: "highest_rating", label: VI.PRODUCTS.TOP_RATED },
  { value: "most_reviewed", label: VI.PRODUCTS.MOST_REVIEWED },
  { value: "price_asc", label: VI.PRODUCTS.PRICE_LOW_TO_HIGH },
  { value: "price_desc", label: VI.PRODUCTS.PRICE_HIGH_TO_LOW },
] as const;

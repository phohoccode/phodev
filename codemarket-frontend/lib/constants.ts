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

export function mediaUrl(value?: string | null) {
  if (!value) return "";
  if (value.startsWith("http://") || value.startsWith("https://")) return value;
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

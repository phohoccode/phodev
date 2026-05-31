import { VI } from "./i18n/vi";

export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME ?? "CodeMarket";
export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

export const SORT_OPTIONS = [
  { value: "latest", label: VI.PRODUCTS.LATEST },
  { value: "best_selling", label: VI.PRODUCTS.BEST_SELLING },
  { value: "highest_rating", label: VI.PRODUCTS.TOP_RATED },
  { value: "most_reviewed", label: VI.PRODUCTS.MOST_REVIEWED },
  { value: "price_asc", label: VI.PRODUCTS.PRICE_LOW_TO_HIGH },
  { value: "price_desc", label: VI.PRODUCTS.PRICE_HIGH_TO_LOW },
] as const;

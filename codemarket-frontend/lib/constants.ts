import { VI } from "./i18n/vi";

export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME ?? "CodeMarket";
const TELEGRAM_USERNAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]{4,31}$/;

export interface TelegramSupportConfig {
  username: string;
  displayUsername: string;
  url: string;
}

export function getTelegramSupportConfig(
  value = process.env.NEXT_PUBLIC_TELEGRAM_SUPPORT_USERNAME,
): TelegramSupportConfig | null {
  const username = value?.trim().replace(/^@/, "");
  if (!username || !TELEGRAM_USERNAME_PATTERN.test(username)) return null;

  return {
    username,
    displayUsername: `@${username}`,
    url: `https://t.me/${username}`,
  };
}

export const TELEGRAM_SUPPORT = getTelegramSupportConfig();
export const SITE_NAME =
  process.env.NEXT_PUBLIC_SITE_NAME ?? process.env.NEXT_PUBLIC_APP_NAME ?? "PHODEV.STORE";
export const SITE_DESCRIPTION =
  process.env.NEXT_PUBLIC_SITE_DESCRIPTION ??
  "Nền tảng mua bán mã nguồn, template, UI kit và sản phẩm số dành cho lập trình viên.";
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? "http://localhost:3000";
export const DEFAULT_OG_IMAGE =
  process.env.NEXT_PUBLIC_DEFAULT_OG_IMAGE ?? "/images/logo.jpg";
export const PUBLIC_API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";
export const PUBLIC_API_ORIGIN = PUBLIC_API_BASE_URL.replace(/\/api\/?$/, "").replace(/\/$/, "");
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
export const MAX_PRODUCT_IMAGES = Number(
  process.env.NEXT_PUBLIC_MAX_PRODUCT_IMAGES ?? 11,
);

export function mediaUrl(value?: string | null) {
  if (!value) return "";
  if (value.startsWith("http://") || value.startsWith("https://")) return value;
  if (value.startsWith("/placeholder") || value.startsWith("/images/")) return value;
  return `${PUBLIC_API_ORIGIN}${value.startsWith("/") ? value : `/${value}`}`;
}

export const SORT_OPTIONS = [
  { value: "latest", label: VI.PRODUCTS.LATEST },
  { value: "best_selling", label: VI.PRODUCTS.BEST_SELLING },
  { value: "highest_rating", label: VI.PRODUCTS.TOP_RATED },
  { value: "most_reviewed", label: VI.PRODUCTS.MOST_REVIEWED },
  { value: "price_asc", label: VI.PRODUCTS.PRICE_LOW_TO_HIGH },
  { value: "price_desc", label: VI.PRODUCTS.PRICE_HIGH_TO_LOW },
] as const;

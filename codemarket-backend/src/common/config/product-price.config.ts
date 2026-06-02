export const DEFAULT_MIN_PRODUCT_PRICE = 10_000;
export const DEFAULT_MAX_PRODUCT_PRICE = 50_000_000;

export function formatVnd(value: number) {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value);
}

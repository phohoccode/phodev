export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME ?? 'CodeMarket';
export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

export const SORT_OPTIONS = [
  { value: 'latest', label: 'Latest' },
  { value: 'best_selling', label: 'Best selling' },
  { value: 'highest_rating', label: 'Top rated' },
  { value: 'price_asc', label: 'Price low to high' },
  { value: 'price_desc', label: 'Price high to low' },
] as const;

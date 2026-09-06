export type SellerRankingPeriod = "week" | "month" | "all";

export const SELLER_RANKING_PERIOD_LABELS: Record<
  SellerRankingPeriod,
  string
> = {
  week: "7 ngày",
  month: "tháng này",
  all: "toàn thời gian",
};

export function getSellerRankingPeriodLabel(period: SellerRankingPeriod) {
  return SELLER_RANKING_PERIOD_LABELS[period];
}

export interface SellerRankingItem {
  rank: number;
  score: number;
  seller: {
    id: string;
    slug: string;
    shopName: string;
    avatarUrl?: string | null;
  };
  stats: {
    /** Sales are scoped to the ranking period; reputation is lifetime. */
    salesCount: number;
    averageRating: number | null;
    reviewCount: number;
    /** Approved, non-deleted products currently visible in the storefront. */
    approvedProductCount: number;
  };
}

export interface SellerRankingResponse {
  period: SellerRankingPeriod;
  generatedAt: string;
  items: SellerRankingItem[];
}

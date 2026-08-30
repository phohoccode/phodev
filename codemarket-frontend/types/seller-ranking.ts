export type SellerRankingPeriod = "week" | "month" | "all";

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
    salesCount: number;
    averageRating: number;
    reviewCount: number;
    approvedProductCount: number;
  };
}

export interface SellerRankingResponse {
  period: SellerRankingPeriod;
  generatedAt: string;
  items: SellerRankingItem[];
}

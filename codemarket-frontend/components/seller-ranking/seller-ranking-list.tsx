import { SellerRankingCard } from "./seller-ranking-card";
import type {
  SellerRankingItem,
  SellerRankingPeriod,
} from "@/types/seller-ranking";

export function SellerRankingList({
  items,
  compact = false,
  period = "month",
}: {
  items: SellerRankingItem[];
  compact?: boolean;
  period?: SellerRankingPeriod;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => (
        <SellerRankingCard
          key={item.seller.id}
          item={item}
          compact={compact}
          period={period}
        />
      ))}
    </div>
  );
}

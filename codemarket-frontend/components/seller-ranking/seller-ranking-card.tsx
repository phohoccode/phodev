import Link from "next/link";
import { ArrowRight, Star, Trophy } from "lucide-react";
import { ShopAvatar } from "@/components/seller/shop-avatar";
import { cn } from "@/lib/utils";
import {
  getSellerRankingPeriodLabel,
  type SellerRankingItem,
  type SellerRankingPeriod,
} from "@/types/seller-ranking";

type SellerRankingCardProps = {
  item: SellerRankingItem;
  compact?: boolean;
  period?: SellerRankingPeriod;
};

export function SellerRankingCard({
  item,
  compact = false,
  period = "month",
}: SellerRankingCardProps) {
  const { seller, stats } = item;
  const periodLabel = getSellerRankingPeriodLabel(period);
  const rating = stats.averageRating !== null && Number.isFinite(stats.averageRating)
    ? stats.averageRating.toFixed(1)
    : "—";
  const hasRating = stats.reviewCount > 0 && stats.averageRating !== null;
  const salesLabel = period === "all" ? "Đã bán" : `Bán ${periodLabel}`;
  const rankLabel = `Hạng ${item.rank}`;
  const featured = item.rank === 1 && !compact;

  return (
    <article
      className={cn(
        "neo-card flex min-w-0 flex-col gap-4 bg-paper p-4",
        featured && "border-acid bg-acid",
      )}
      aria-label={`${rankLabel}: ${seller.shopName}`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <div
          className={cn(
            "grid h-10 w-10 shrink-0 place-items-center border-2 border-black bg-white text-sm font-black shadow-brutal-sm",
            featured && "bg-yellow-300",
          )}
          aria-label={rankLabel}
        >
          {item.rank <= 3 ? (
            <Trophy aria-hidden="true" className="h-5 w-5" />
          ) : (
            `#${item.rank}`
          )}
          <span className="sr-only">{rankLabel}</span>
        </div>
        <ShopAvatar
          shopName={seller.shopName}
          avatarUrl={seller.avatarUrl}
          size="md"
          className={compact ? "h-14 w-14 text-2xl" : undefined}
        />
        <div className="min-w-0 flex-1">
          <Link
            href={`/sellers/${seller.slug}`}
            className="block truncate text-lg font-black uppercase text-black underline decoration-2 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
            title={seller.shopName}
          >
            {seller.shopName}
          </Link>
          <p className="mt-1 text-xs font-black uppercase text-muted">
            {rankLabel}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-sm font-bold sm:grid-cols-3">
        <div className="border-2 border-black bg-white p-2">
          <p className="flex items-center gap-1 text-xs uppercase text-muted">
            <Star
              aria-hidden="true"
              className="h-3.5 w-3.5 fill-acid text-black"
            />
            Đánh giá
          </p>
          <p className="mt-1 font-black tabular-nums">
            {stats.reviewCount === 0
              ? "Chưa có"
              : hasRating
                ? `${rating} (${stats.reviewCount})`
                : "—"}
          </p>
        </div>
        <div className="border-2 border-black bg-white p-2">
          <p className="text-xs uppercase text-muted">{salesLabel}</p>
          <p className="mt-1 font-black tabular-nums">
            {stats.salesCount.toLocaleString("vi-VN")}
          </p>
        </div>
        <div className="border-2 border-black bg-white p-2">
          <p className="text-xs uppercase text-muted">Sản phẩm</p>
          <p className="mt-1 font-black tabular-nums">
            {stats.approvedProductCount.toLocaleString("vi-VN")}
          </p>
        </div>
      </div>

      {!compact ? (
        <div className="flex items-center justify-between gap-3 border-t-2 border-black pt-3">
          <span className="text-xs font-black uppercase text-muted">
            Điểm xếp hạng:{" "}
            {Number.isFinite(item.score) ? item.score.toFixed(2) : "—"}
          </span>
          <Link
            href={`/sellers/${seller.slug}`}
            className="inline-flex shrink-0 items-center gap-1.5 border-2 border-black bg-white px-3 py-2 text-xs font-black uppercase shadow-brutal-sm transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-brutal"
          >
            Xem cửa hàng
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>
      ) : null}
    </article>
  );
}

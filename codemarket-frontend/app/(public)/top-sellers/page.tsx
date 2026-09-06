import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/common/empty-state";
import { SellerRankingList } from "@/components/seller-ranking/seller-ranking-list";
import { buttonClassName } from "@/components/ui/button";
import { getPublicSellerRanking } from "@/lib/server/public-marketplace";
import { buildMetadata } from "@/lib/seo";
import type { SellerRankingPeriod } from "@/types/seller-ranking";

type TopSellersPageProps = {
  searchParams: Promise<{ period?: string }>;
};

const periods: Array<{
  value: SellerRankingPeriod;
  label: string;
}> = [
  { value: "week", label: "Tuần" },
  { value: "month", label: "Tháng" },
  { value: "all", label: "Tổng" },
];

export const metadata: Metadata = buildMetadata({
  title: "Người bán hàng đầu",
  description:
    "Khám phá những người bán nổi bật trên PHODEV.STORE dựa trên hoạt động bán hàng và đánh giá hợp lệ.",
  path: "/top-sellers",
  keywords: ["top seller", "người bán nổi bật", "PHODEV.STORE"],
});

function normalizePeriod(value?: string): SellerRankingPeriod {
  return value === "week" || value === "all" ? value : "month";
}

export default async function TopSellersPage({
  searchParams,
}: TopSellersPageProps) {
  const period = normalizePeriod((await searchParams).period);
  const ranking = await getPublicSellerRanking(period, 50);

  return (
    <main className="mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      <header className="neo-panel bg-acid p-6 sm:p-8">
        <p className="text-sm font-black uppercase text-black">PHODEV.STORE</p>
        <h1 className="mt-2 neo-page-title">Bảng xếp hạng người bán</h1>
        <p className="mt-3 max-w-2xl text-sm font-bold leading-6 text-black">
          Những người bán nổi bật dựa trên các giao dịch và đánh giá hợp lệ.
        </p>
      </header>

      <nav
        className="mt-6 flex flex-wrap gap-3"
        aria-label="Khoảng thời gian xếp hạng"
      >
        {periods.map((option) => {
          const active = option.value === period;
          return (
            <Link
              key={option.value}
              href={`/top-sellers?period=${option.value}`}
              aria-current={active ? "page" : undefined}
              className={buttonClassName(
                active ? "yellow" : "secondary",
                active ? "translate-x-0.5 translate-y-0.5" : undefined,
              )}
            >
              {option.label}
            </Link>
          );
        })}
      </nav>

      <p className="mt-4 text-sm font-bold text-muted">
        {period === "week"
          ? "Xếp hạng dựa trên 7 ngày gần nhất."
          : period === "month"
            ? "Xếp hạng dựa trên doanh số trong tháng hiện tại."
            : "Xếp hạng dựa trên toàn thời gian."}
      </p>

      <section className="mt-6" aria-live="polite">
        {ranking.items.length ? (
          <SellerRankingList items={ranking.items} period={period} />
        ) : (
          <EmptyState
            title="Chưa có người bán đủ điều kiện xếp hạng"
            description="Hãy khám phá các sản phẩm đang được bán trên marketplace."
          />
        )}
      </section>
    </main>
  );
}

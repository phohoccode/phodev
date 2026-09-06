import { Prisma, ProductStatus, RefundStatus, ReviewStatus } from "@prisma/client";

export type SellerReputationPeriodFilter = {
  gte: Date;
  lt: Date;
};

export type SellerReputationAggregateRow = {
  sellerId: string;
  ratingSum: bigint | number | string | null;
  reviewCount: bigint | number | string;
};

export type MarketplaceReputationAggregateRow = {
  ratingSum: bigint | number | string | null;
  reviewCount: bigint | number | string;
};

export type SellerReputationStats = {
  averageRating: number | null;
  reviewCount: number;
};

function reviewPeriodSql(periodFilter?: SellerReputationPeriodFilter) {
  return periodFilter
    ? Prisma.sql`
        AND r.created_at >= ${periodFilter.gte}
        AND r.created_at < ${periodFilter.lt}
      `
    : Prisma.empty;
}

function eligibleReviewSql() {
  return Prisma.sql`
    AND p.deleted_at IS NULL
    AND p.status = ${ProductStatus.approved}
    AND r.status = ${ReviewStatus.visible}
    AND r.deleted_at IS NULL
    AND NOT EXISTS (
      SELECT 1
      FROM refunds rf
      WHERE rf.order_item_id = r.order_item_id
        AND rf.status = ${RefundStatus.COMPLETED}
    )
    AND NOT EXISTS (
      SELECT 1
      FROM order_items soi
      INNER JOIN orders so ON so.id = soi.order_id
      INNER JOIN seller_profiles ssp ON ssp.id = soi.seller_id
      WHERE soi.id = r.order_item_id
        AND so.user_id = ssp.user_id
    )
  `;
}

export async function aggregateSellerReputation(
  prisma: { $queryRaw: <T>(query: Prisma.Sql) => Promise<T> },
  sellerIds: string[],
  periodFilter?: SellerReputationPeriodFilter,
) {
  if (!sellerIds.length) return [] as SellerReputationAggregateRow[];

  return prisma.$queryRaw<SellerReputationAggregateRow[]>(Prisma.sql`
    SELECT p.seller_id AS sellerId,
           COALESCE(SUM(r.rating), 0) AS ratingSum,
           COUNT(*) AS reviewCount
    FROM reviews r
    INNER JOIN products p ON p.id = r.product_id
    WHERE p.seller_id IN (${Prisma.join(sellerIds)})
      ${eligibleReviewSql()}
      ${reviewPeriodSql(periodFilter)}
    GROUP BY p.seller_id
  `);
}

export async function aggregateMarketplaceReputation(
  prisma: { $queryRaw: <T>(query: Prisma.Sql) => Promise<T> },
  periodFilter?: SellerReputationPeriodFilter,
) {
  return prisma.$queryRaw<MarketplaceReputationAggregateRow[]>(Prisma.sql`
    SELECT COALESCE(SUM(r.rating), 0) AS ratingSum,
           COUNT(*) AS reviewCount
    FROM reviews r
    INNER JOIN products p ON p.id = r.product_id
    WHERE 1 = 1
      ${eligibleReviewSql()}
      ${reviewPeriodSql(periodFilter)}
  `);
}

export function toSellerReputationStats(
  row: SellerReputationAggregateRow | undefined,
): SellerReputationStats {
  const reviewCount = row ? Number(row.reviewCount) : 0;
  const ratingSum = row ? Number(row.ratingSum ?? 0) : 0;
  return {
    averageRating:
      reviewCount > 0 && Number.isFinite(ratingSum)
        ? Number((ratingSum / reviewCount).toFixed(2))
        : null,
    reviewCount: Number.isFinite(reviewCount) ? reviewCount : 0,
  };
}

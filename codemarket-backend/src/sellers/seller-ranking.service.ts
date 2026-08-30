import { Injectable } from "@nestjs/common";
import {
  OrderStatus,
  ProductStatus,
  Prisma,
  RefundStatus,
  ReviewStatus,
  SellerStatus,
  UserStatus,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import {
  SELLER_RANKING_CACHE_TTL_MS,
  SELLER_RANKING_MAX_LIMIT,
  SELLER_RANKING_RATING_PRIOR_REVIEWS,
  SELLER_RANKING_WEIGHTS,
} from "./seller-ranking.constants";
import {
  SellerRankingPeriod,
  SellerRankingQueryDto,
} from "./dto/seller-ranking-query.dto";

type SellerStats = {
  salesCount: number;
  revenue: number;
  ratingSum: number;
  reviewCount: number;
  approvedProductCount: number;
};

type ReviewAggregateRow = {
  sellerId: string;
  ratingSum: bigint | number | string | null;
  reviewCount: bigint | number | string;
};

type SalesAggregateRow = {
  sellerId: string;
  salesCount: bigint | number | string;
  revenue: bigint | number | string | null;
};

type MarketplaceReviewAggregateRow = {
  ratingSum: bigint | number | string | null;
  reviewCount: bigint | number | string;
};

type RankingItem = {
  rank: number;
  score: number;
  seller: {
    id: string;
    slug: string;
    shopName: string;
    avatarUrl: string | null;
  };
  stats: {
    salesCount: number;
    averageRating: number;
    reviewCount: number;
    approvedProductCount: number;
  };
};

type RankingResult = {
  period: SellerRankingPeriod;
  generatedAt: string;
  items: RankingItem[];
};

type RankingCacheEntry = {
  result: RankingResult;
  expiresAt: number;
};

@Injectable()
export class SellerRankingService {
  private readonly cache = new Map<SellerRankingPeriod, RankingCacheEntry>();
  private readonly inFlight = new Map<
    SellerRankingPeriod,
    Promise<RankingResult>
  >();
  private cacheGeneration = 0;

  constructor(private readonly prisma: PrismaService) {}

  async getRanking(query: SellerRankingQueryDto) {
    const period = query.period ?? "month";
    const limit = Math.min(
      SELLER_RANKING_MAX_LIMIT,
      Math.max(1, query.limit ?? 10),
    );
    const now = Date.now();
    const cached = this.cache.get(period);
    if (cached && cached.expiresAt > now) {
      return this.sliceResult(cached.result, limit);
    }

    let calculation = this.inFlight.get(period);
    if (!calculation) {
      const generation = this.cacheGeneration;
      calculation = this.calculateRanking(period);
      this.inFlight.set(period, calculation);
      void calculation
        .then(
          (result) => {
            if (generation === this.cacheGeneration) {
              this.cache.set(period, {
                result,
                expiresAt: Date.now() + SELLER_RANKING_CACHE_TTL_MS,
              });
            }
          },
          () => undefined,
        )
        .finally(() => {
          if (this.inFlight.get(period) === calculation) {
            this.inFlight.delete(period);
          }
        });
    }

    return this.sliceResult(await calculation, limit);
  }

  /** Clear local entries after a critical moderation change. */
  invalidateCache() {
    this.cacheGeneration += 1;
    this.cache.clear();
  }

  private async calculateRanking(period: SellerRankingPeriod) {
    const periodStart = this.periodStart(period);
    const periodFilter = periodStart ? { gte: periodStart } : undefined;

    // One candidate query plus one aggregate per metric. No per-seller queries.
    const sellers = await this.prisma.sellerProfile.findMany({
      where: {
        status: SellerStatus.approved,
        deletedAt: null,
        user: { status: UserStatus.active, deletedAt: null },
        products: {
          some: { status: ProductStatus.approved, deletedAt: null },
        },
      },
      select: {
        id: true,
        slug: true,
        shopName: true,
        avatarUrl: true,
      },
    });

    if (!sellers.length) {
      return { period, generatedAt: new Date().toISOString(), items: [] };
    }

    const sellerIds = sellers.map((seller) => seller.id);
    const [sales, products, reviews, marketplaceReviews] = await Promise.all([
      this.aggregateSales(sellerIds, periodFilter),
      this.prisma.product.groupBy({
        by: ["sellerId"],
        where: {
          sellerId: { in: sellerIds },
          status: ProductStatus.approved,
          deletedAt: null,
        },
        _count: { _all: true },
      }),
      this.aggregateReviews(sellerIds, periodFilter),
      this.aggregateMarketplaceReviews(periodFilter),
    ]);

    const marketplaceReview = marketplaceReviews[0];
    const marketplaceReviewCount = marketplaceReview
      ? this.toNumber(marketplaceReview.reviewCount)
      : 0;
    const marketplaceRating = marketplaceReviewCount
      ? this.toNumber(marketplaceReview?.ratingSum ?? 0) /
        marketplaceReviewCount
      : 0;
    const statsBySeller = new Map<string, SellerStats>();
    for (const seller of sellers) {
      statsBySeller.set(seller.id, {
        salesCount: 0,
        revenue: 0,
        ratingSum: 0,
        reviewCount: 0,
        approvedProductCount: 0,
      });
    }
    for (const row of sales) {
      const stats = statsBySeller.get(row.sellerId);
      if (!stats) continue;
      stats.salesCount = this.toNumber(row.salesCount);
      stats.revenue = this.toNumber(row.revenue);
    }
    for (const row of products) {
      const stats = statsBySeller.get(row.sellerId);
      if (stats) stats.approvedProductCount = row._count._all;
    }
    for (const row of reviews) {
      const stats = statsBySeller.get(row.sellerId);
      if (!stats) continue;
      stats.ratingSum = this.toNumber(row.ratingSum);
      stats.reviewCount = this.toNumber(row.reviewCount);
    }

    const maxSales = this.maxMetric(
      [...statsBySeller.values()].map((stats) =>
        this.logMetric(stats.salesCount),
      ),
    );
    const maxRevenue = this.maxMetric(
      [...statsBySeller.values()].map((stats) => this.logMetric(stats.revenue)),
    );
    const maxReviews = this.maxMetric(
      [...statsBySeller.values()].map((stats) =>
        this.logMetric(stats.reviewCount),
      ),
    );
    const maxProducts = this.maxMetric(
      [...statsBySeller.values()].map((stats) =>
        this.logMetric(stats.approvedProductCount),
      ),
    );

    const ranked = sellers.map((seller) => {
      const stats = statsBySeller.get(seller.id)!;
      const averageRating = stats.reviewCount
        ? this.clamp(stats.ratingSum / stats.reviewCount / 5) * 5
        : 0;
      const weightedRating = this.bayesianRating(
        averageRating,
        stats.reviewCount,
        marketplaceRating,
      );
      const rawScore =
        SELLER_RANKING_WEIGHTS.sales *
          this.normalize(this.logMetric(stats.salesCount), maxSales) *
          100 +
        SELLER_RANKING_WEIGHTS.revenue *
          this.normalize(this.logMetric(stats.revenue), maxRevenue) *
          100 +
        SELLER_RANKING_WEIGHTS.rating * this.clamp(weightedRating / 5) * 100 +
        SELLER_RANKING_WEIGHTS.reviews *
          this.normalize(this.logMetric(stats.reviewCount), maxReviews) *
          100 +
        SELLER_RANKING_WEIGHTS.products *
          this.normalize(
            this.logMetric(stats.approvedProductCount),
            maxProducts,
          ) *
          100;

      const score = this.clamp(rawScore / 100) * 100;
      return {
        seller,
        stats: {
          salesCount: stats.salesCount,
          averageRating: Number(averageRating.toFixed(2)),
          reviewCount: stats.reviewCount,
          approvedProductCount: stats.approvedProductCount,
        },
        weightedRating,
        rawScore: score,
        score: Number(score.toFixed(2)),
      };
    });

    ranked.sort(
      (a, b) =>
        b.rawScore - a.rawScore ||
        b.weightedRating - a.weightedRating ||
        b.stats.salesCount - a.stats.salesCount ||
        b.stats.reviewCount - a.stats.reviewCount ||
        a.seller.id.localeCompare(b.seller.id),
    );

    return {
      period,
      generatedAt: new Date().toISOString(),
      items: ranked.map((item, index) => ({
        rank: index + 1,
        score: item.score,
        seller: item.seller,
        stats: item.stats,
      })),
    };
  }

  private sliceResult(result: RankingResult, limit: number): RankingResult {
    return {
      period: result.period,
      generatedAt: result.generatedAt,
      items: result.items.slice(0, limit).map((item) => ({
        ...item,
        seller: { ...item.seller },
        stats: { ...item.stats },
      })),
    };
  }

  private periodStart(period: SellerRankingPeriod) {
    if (period === "all") return null;
    const days = period === "week" ? 7 : 30;
    return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  }

  private async aggregateReviews(
    sellerIds: string[],
    periodFilter: { gte: Date } | undefined,
  ) {
    const periodSql = periodFilter
      ? Prisma.sql`AND r.created_at >= ${periodFilter.gte}`
      : Prisma.empty;
    return this.prisma.$queryRaw<ReviewAggregateRow[]>(Prisma.sql`
      SELECT p.seller_id AS sellerId,
             COALESCE(SUM(r.rating), 0) AS ratingSum,
             COUNT(*) AS reviewCount
      FROM reviews r
      INNER JOIN products p ON p.id = r.product_id
      WHERE p.seller_id IN (${Prisma.join(sellerIds)})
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
        ${periodSql}
      GROUP BY p.seller_id
    `);
  }

  private async aggregateSales(
    sellerIds: string[],
    periodFilter: { gte: Date } | undefined,
  ) {
    const periodSql = periodFilter
      ? Prisma.sql`AND o.paid_at >= ${periodFilter.gte}`
      : Prisma.empty;
    return this.prisma.$queryRaw<SalesAggregateRow[]>(Prisma.sql`
      SELECT oi.seller_id AS sellerId,
             COUNT(*) AS salesCount,
             COALESCE(SUM(oi.total_price), 0) AS revenue
      FROM order_items oi
      INNER JOIN orders o ON o.id = oi.order_id
      INNER JOIN seller_profiles sp ON sp.id = oi.seller_id
      WHERE oi.seller_id IN (${Prisma.join(sellerIds)})
        AND o.status = ${OrderStatus.paid}
        AND o.deleted_at IS NULL
        AND o.user_id <> sp.user_id
        AND NOT EXISTS (
          SELECT 1
          FROM refunds rf
          WHERE rf.order_item_id = oi.id
            AND rf.status = ${RefundStatus.COMPLETED}
        )
        ${periodSql}
      GROUP BY oi.seller_id
    `);
  }

  private async aggregateMarketplaceReviews(
    periodFilter: { gte: Date } | undefined,
  ) {
    const periodSql = periodFilter
      ? Prisma.sql`AND r.created_at >= ${periodFilter.gte}`
      : Prisma.empty;
    return this.prisma.$queryRaw<MarketplaceReviewAggregateRow[]>(Prisma.sql`
      SELECT COALESCE(SUM(r.rating), 0) AS ratingSum,
             COUNT(*) AS reviewCount
      FROM reviews r
      INNER JOIN products p ON p.id = r.product_id
      WHERE p.deleted_at IS NULL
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
        ${periodSql}
    `);
  }

  private bayesianRating(
    average: number,
    reviewCount: number,
    marketplace: number,
  ) {
    const m = SELLER_RANKING_RATING_PRIOR_REVIEWS;
    return (
      this.clamp(
        ((reviewCount / (reviewCount + m)) * average +
          (m / (reviewCount + m)) * marketplace) /
          5,
      ) * 5
    );
  }

  private logMetric(value: number) {
    return Math.log10(Math.max(0, value) + 1);
  }

  private maxMetric(values: number[]) {
    return Math.max(0, ...values);
  }

  private normalize(value: number, max: number) {
    return max > 0 ? this.clamp(value / max) : 0;
  }

  private clamp(value: number) {
    return Math.min(1, Math.max(0, value));
  }

  private toNumber(value: bigint | number | string | null) {
    const numeric = value === null ? 0 : Number(value);
    return Number.isFinite(numeric) ? numeric : 0;
  }
}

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

@Injectable()
export class SellerRankingService {
  constructor(private readonly prisma: PrismaService) {}

  async getRanking(query: SellerRankingQueryDto) {
    const period = query.period ?? "month";
    const limit = query.limit ?? 10;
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
      this.prisma.orderItem.groupBy({
        by: ["sellerId"],
        where: {
          sellerId: { in: sellerIds },
          order: {
            status: OrderStatus.paid,
            deletedAt: null,
            paidAt: periodFilter,
          },
          refunds: { none: { status: RefundStatus.COMPLETED } },
        },
        _count: { _all: true },
        _sum: { totalPrice: true },
      }),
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
      this.prisma.review.aggregate({
        where: {
          status: ReviewStatus.visible,
          deletedAt: null,
          product: { status: ProductStatus.approved, deletedAt: null },
          createdAt: periodFilter,
        },
        _sum: { rating: true },
        _count: { _all: true },
      }),
    ]);

    const marketplaceRating = marketplaceReviews._count._all
      ? Number(marketplaceReviews._sum.rating ?? 0) /
        marketplaceReviews._count._all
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
      stats.salesCount = row._count._all;
      stats.revenue = Number(row._sum.totalPrice ?? 0);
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
        ? stats.ratingSum / stats.reviewCount
        : 0;
      const weightedRating = this.bayesianRating(
        averageRating,
        stats.reviewCount,
        marketplaceRating,
      );
      const score =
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
      items: ranked.slice(0, limit).map((item, index) => ({
        rank: index + 1,
        score: item.score,
        seller: item.seller,
        stats: item.stats,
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
        ${periodSql}
      GROUP BY p.seller_id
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
    return value === null ? 0 : Number(value);
  }
}

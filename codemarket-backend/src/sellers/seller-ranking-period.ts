import { vietnamMonthStart } from "../common/date/vietnam-date";
import type { SellerRankingPeriod } from "./dto/seller-ranking-query.dto";
import type { SellerReputationPeriodFilter } from "./seller-reputation";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Ranking windows use Vietnam business time for calendar-month boundaries.
 * Week remains the existing rolling seven-day window.
 */
export function getSellerRankingPeriodFilter(
  period: SellerRankingPeriod,
  now = new Date(),
): SellerReputationPeriodFilter | undefined {
  if (period === "all") return undefined;
  if (period === "month") {
    return { gte: vietnamMonthStart(now), lt: now };
  }
  return {
    gte: new Date(now.getTime() - WEEK_MS),
    lt: now,
  };
}

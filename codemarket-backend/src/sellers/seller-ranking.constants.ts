/**
 * Ranking is intentionally derived at read time.  Keeping the policy here
 * makes the formula reviewable and prevents weight drift between endpoints.
 */
export const SELLER_RANKING_WEIGHTS = {
  sales: 0.4,
  revenue: 0.2,
  rating: 0.2,
  reviews: 0.1,
  products: 0.1,
} as const;

export const SELLER_RANKING_RATING_PRIOR_REVIEWS = 10;
export const SELLER_RANKING_MAX_LIMIT = 50;

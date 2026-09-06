import { useState } from "react";
import { Box, Button, Icon, Text } from "zmp-ui";
import { EmptyState } from "@/components/feedback";
import { FallbackAvatar } from "@/components/fallback-avatar";
import type { MarketplaceReview } from "@/services/marketplace";
import { formatDate } from "@/utils/format";

function RatingStars({ rating, size = 16 }: { rating: number; size?: number }) {
  const normalizedRating = Math.min(
    5,
    Math.max(0, Number.isFinite(rating) ? rating : 0),
  );
  const activeStars = Math.round(normalizedRating);

  return (
    <span
      className="inline-flex shrink-0 items-center gap-0.5"
      role="img"
      aria-label={`${normalizedRating.toFixed(1)} trên 5 sao`}
    >
      {Array.from({ length: 5 }, (_, index) => (
        <Icon
          key={index}
          icon={index < activeStars ? "zi-star-solid" : "zi-star"}
          size={size}
          className={index < activeStars ? "text-warning" : "text-line"}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

function ReviewItem({ review }: { review: MarketplaceReview }) {
  const reviewerName =
    review.user?.fullName ?? review.user?.username ?? "Người dùng";

  return (
    <div className="border-t border-line py-3.5 first:mt-3.5">
      <div className="flex min-w-0 items-start gap-2.5">
        <FallbackAvatar
          src={review.user?.avatarUrl}
          name={reviewerName}
          size={40}
          className="shrink-0"
        />
        <div className="min-w-0 flex-1">
          <Text className="block break-words font-semibold leading-tight text-ink">
            {reviewerName}
          </Text>
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-tight text-muted">
            <RatingStars rating={review.rating} size={14} />
            <span className="font-medium text-ink-soft">
              {review.rating.toFixed(1)}
            </span>
            {review.createdAt ? (
              <>
                <span aria-hidden="true">·</span>
                <span>{formatDate(review.createdAt)}</span>
              </>
            ) : null}
          </div>
        </div>
      </div>
      {review.content ? (
        <Text className="mt-2.5 block whitespace-pre-wrap break-words leading-relaxed text-ink-soft">
          {review.content}
        </Text>
      ) : null}
    </div>
  );
}

export function ReviewSection({
  averageRating,
  reviewCount,
  reviews = [],
  hasMore = false,
  loadingMore = false,
  onLoadMore,
}: {
  averageRating: number;
  reviewCount: number;
  reviews?: MarketplaceReview[];
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const visibleReviews = expanded ? reviews : reviews.slice(0, 3);
  const hasRecentSubset =
    visibleReviews.length > 0 && reviewCount > visibleReviews.length;

  return (
    <Box>
      <Text.Title size="normal">Đánh giá</Text.Title>
      <div className="my-3 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-mini-md bg-surface-muted p-3.5">
        <div className="shrink-0">
          <Text className="block text-2xl font-bold leading-none tabular-nums text-brand-strong">
            {averageRating.toFixed(1)}
          </Text>
          <Text
            size="small"
            className="mt-1 block text-xs leading-tight text-muted"
          >
            {reviewCount} đánh giá
          </Text>
        </div>
        <RatingStars rating={averageRating} size={17} />
      </div>
      {hasRecentSubset ? (
        <Text
          size="small"
          className="mt-3 block text-xs font-medium text-muted"
        >
          Đánh giá gần đây
        </Text>
      ) : null}
      {visibleReviews.length ? (
        visibleReviews.map((review) => (
          <ReviewItem key={review.id} review={review} />
        ))
      ) : (
        <EmptyState
          title="Chưa có đánh giá"
          message="Hãy là người đầu tiên chia sẻ trải nghiệm về sản phẩm này."
        />
      )}
      {hasMore && onLoadMore ? (
        <Button
          className="mt-3 w-full"
          variant="secondary"
          loading={loadingMore}
          disabled={loadingMore}
          onClick={() => {
            setExpanded(true);
            onLoadMore();
          }}
        >
          {loadingMore ? "Đang tải..." : "Xem thêm đánh giá"}
        </Button>
      ) : null}
    </Box>
  );
}

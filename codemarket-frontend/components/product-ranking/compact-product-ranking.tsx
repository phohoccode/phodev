"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, RotateCcw } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { buttonClassName } from "@/components/ui/button";
import {
  ProductPerformanceIdentity,
  ProductPerformanceMetrics,
  ProductPerformanceRowSkeleton,
  ProductThumbnail,
  RankBadge,
  type ProductPerformanceItem,
} from "@/components/product-ranking/product-ranking-primitives";

export interface CompactProductRankingItem extends ProductPerformanceItem {
  href?: string | null;
}

interface CompactProductRankingProps {
  items: readonly CompactProductRankingItem[];
  loading?: boolean;
  refreshing?: boolean;
  error?: boolean;
  onRetry?: () => void;
  emptyTitle: string;
  emptyDescription: string;
  ariaLabel: string;
  errorMessage: string;
  showRevenue?: boolean;
  skeletonCount?: number;
}

export function CompactProductRanking({
  items,
  loading = false,
  refreshing = false,
  error = false,
  onRetry,
  emptyTitle,
  emptyDescription,
  ariaLabel,
  errorMessage,
  showRevenue = true,
  skeletonCount = 3,
}: CompactProductRankingProps) {
  if (loading && items.length === 0) {
    return (
      <CompactProductRankingSkeleton
        count={Math.max(skeletonCount, items.length)}
        ariaLabel={ariaLabel}
        showRevenue={showRevenue}
      />
    );
  }

  if (error && items.length === 0) {
    return (
      <div
        className="border-2 border-black bg-punch p-4 text-black shadow-brutal-sm"
        role="alert"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 h-5 w-5 shrink-0"
          />
          <div className="min-w-0">
            <p className="font-black uppercase">{errorMessage}</p>
            {onRetry ? (
              <button
                type="button"
                className={buttonClassName("secondary", "mt-3 h-10")}
                onClick={onRetry}
              >
                <RotateCcw aria-hidden="true" className="h-4 w-4" />
                Thử lại
              </button>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="min-w-0">
      {error ? (
        <div
          className="mb-3 flex flex-col gap-2 border-2 border-black bg-punch/40 p-3 text-sm font-bold sm:flex-row sm:items-center sm:justify-between"
          role="alert"
        >
          <span className="flex items-start gap-2">
            <AlertTriangle
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0"
            />
            {errorMessage}
          </span>
          {onRetry ? (
            <button
              type="button"
              className={buttonClassName("secondary", "h-10 w-fit")}
              onClick={onRetry}
            >
              <RotateCcw aria-hidden="true" className="h-4 w-4" />
              Thử lại
            </button>
          ) : null}
        </div>
      ) : null}
      {refreshing ? (
        <p
          className="mb-3 text-xs font-black uppercase text-muted"
          role="status"
        >
          Đang cập nhật bảng xếp hạng...
        </p>
      ) : null}
      <ol className="grid min-w-0 gap-3" aria-label={ariaLabel}>
        {items.map((item, index) => (
          <CompactProductRankingRow
            key={item.id}
            item={item}
            rank={index + 1}
            showRevenue={showRevenue}
          />
        ))}
      </ol>
    </div>
  );
}

function CompactProductRankingRow({
  item,
  rank,
  showRevenue,
}: {
  item: CompactProductRankingItem;
  rank: number;
  showRevenue: boolean;
}) {
  const identity = (
    <div className="flex min-w-0 flex-1 items-start gap-3">
      <RankBadge rank={rank} />
      <div className="md:block hidden">
        <ProductThumbnail
          src={item.thumbnail}
          title={item.title}
          size="detailed"
        />
      </div>
      <ProductPerformanceIdentity
        title={item.title}
        slug={item.slug}
        secondaryText={item.secondaryText}
        availability={item.availability}
        isAvailable={item.isAvailable}
      />
    </div>
  );

  return (
    <li className="min-w-0 border-2 border-black bg-paper p-3 transition-colors hover:bg-white sm:p-4">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
        {item.href ? (
          <Link
            href={item.href}
            className="flex min-w-0 flex-1 rounded-sm focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-acid"
            aria-label={"Mở sản phẩm " + item.title}
          >
            {identity}
          </Link>
        ) : (
          identity
        )}
        <ProductPerformanceMetrics
          soldCount={item.soldCount}
          revenue={item.revenue}
          showRevenue={showRevenue}
        />
        {item.href ? (
          <ArrowRight
            aria-hidden="true"
            className="hidden h-4 w-4 shrink-0 text-muted sm:block"
          />
        ) : null}
      </div>
    </li>
  );
}

function CompactProductRankingSkeleton({
  count,
  ariaLabel,
  showRevenue,
}: {
  count: number;
  ariaLabel: string;
  showRevenue: boolean;
}) {
  return (
    <div
      className="grid gap-3"
      aria-busy="true"
      aria-label={ariaLabel}
      role="status"
    >
      {Array.from({ length: count }, (_, index) => (
        <ProductPerformanceRowSkeleton
          key={index}
          showRevenue={showRevenue}
        />
      ))}
    </div>
  );
}

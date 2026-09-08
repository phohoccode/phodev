"use client";

import { Banknote, EyeOff, ShoppingBag } from "lucide-react";
import type { ReactNode } from "react";
import { StatusBadge } from "@/components/ui/status-badge";
import { ImageWithLoading } from "@/components/ui/image-with-loading";
import { mediaUrl } from "@/lib/constants";
import { cn, formatCurrency } from "@/lib/utils";
import type { ProductStatus } from "@/types/seller";

export type ProductAvailabilityStatus =
  | ProductStatus
  | "unavailable"
  | null
  | undefined;

export interface ProductPerformanceItem {
  id: string;
  title: string;
  slug?: string | null;
  thumbnail?: string | null;
  soldCount: number;
  revenue?: number | null;
  secondaryText?: string | null;
  availability?: ProductAvailabilityStatus;
  isAvailable?: boolean;
}

export function RankBadge({ rank }: { rank: number }) {
  return (
    <span
      className={cn(
        "grid h-10 w-12 shrink-0 place-items-center border-2 border-black text-sm font-black",
        rank === 1 ? "bg-acid" : "bg-white",
      )}
      aria-label={"Xếp hạng " + rank}
    >
      #{rank}
    </span>
  );
}

export function ProductThumbnail({
  src,
  title,
  size = "compact",
}: {
  src?: string | null;
  title: string;
  size?: "compact" | "detailed";
}) {
  return (
    <ImageWithLoading
      src={src ? mediaUrl(src) : undefined}
      alt={"Ảnh sản phẩm " + title}
      wrapperClassName={cn(
        "shrink-0 border-2 border-black bg-white",
        size === "detailed" ? "h-16 w-24" : "h-14 w-14",
      )}
      className="h-full w-full object-cover"
    />
  );
}

export function ProductPerformanceIdentity({
  title,
  slug,
  secondaryText,
  availability,
  isAvailable,
}: Pick<
  ProductPerformanceItem,
  "title" | "slug" | "secondaryText" | "availability" | "isAvailable"
>) {
  return (
    <div className="min-w-0">
      <p
        className="line-clamp-2 break-words font-black text-black"
        title={title}
      >
        {title}
      </p>
      {secondaryText || slug ? (
        <p className="mt-1 max-w-full truncate text-xs font-semibold text-muted">
          {secondaryText ?? "/" + slug}
        </p>
      ) : null}
      <ProductAvailabilityBadge
        status={availability}
        isAvailable={isAvailable}
      />
    </div>
  );
}

export function ProductPerformanceMetric({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon?: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wide text-muted">
        {icon}
        {label}
      </p>
      <p className="mt-0.5 truncate text-sm font-black tabular-nums text-black sm:text-base">
        {value}
      </p>
    </div>
  );
}

export function ProductPerformanceMetrics({
  soldCount,
  revenue,
  showRevenue = true,
}: Pick<ProductPerformanceItem, "soldCount" | "revenue"> & {
  showRevenue?: boolean;
}) {
  const hasRevenue = showRevenue && revenue != null;
  return (
    <div
      className={cn(
        hasRevenue ? "grid grid-cols-2" : "flex",
        "gap-3 sm:shrink-0 sm:items-center sm:gap-5",
      )}
    >
      <ProductPerformanceMetric
        label="ĐÃ BÁN"
        value={soldCount.toLocaleString("vi-VN")}
        icon={<ShoppingBagIcon />}
      />
      {hasRevenue ? (
        <ProductPerformanceMetric
          label="DOANH THU"
          value={formatCurrency(revenue)}
          icon={<BanknoteIcon />}
        />
      ) : null}
    </div>
  );
}

export function ProductPerformanceRowSkeleton({
  showRevenue = true,
}: {
  showRevenue?: boolean;
}) {
  return (
    <div
      className="flex min-w-0 flex-col gap-3 border-2 border-black/10 bg-paper p-3 sm:flex-row sm:items-center sm:p-4"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="h-10 w-12 shrink-0 animate-pulse border-2 border-black/10 bg-white" />
        <span className="h-14 w-14 shrink-0 animate-pulse border-2 border-black/10 bg-white" />
        <div className="min-w-0 flex-1">
          <span className="block h-4 w-3/4 animate-pulse bg-black/10" />
          <span className="mt-2 block h-3 w-1/2 animate-pulse bg-black/10" />
        </div>
      </div>
      <div
        className={cn(
          showRevenue ? "grid grid-cols-2" : "flex",
          "gap-3 sm:flex sm:gap-5",
        )}
      >
        <span className="h-9 w-20 animate-pulse bg-black/10" />
        {showRevenue ? (
          <span className="h-9 w-28 animate-pulse bg-black/10" />
        ) : null}
      </div>
    </div>
  );
}

export function ProductAvailabilityBadge({
  status,
  isAvailable,
}: {
  status?: ProductAvailabilityStatus;
  isAvailable?: boolean;
}) {
  if (isAvailable === false) {
    return (
      <StatusBadge
        value="unavailable"
        label="Không còn khả dụng"
        presentation={{
          label: "Không còn khả dụng",
          variant: "danger",
          icon: EyeOff,
        }}
      />
    );
  }

  if (!status || status === "approved") return null;
  return <StatusBadge value={status} domain="product" />;
}

function ShoppingBagIcon() {
  return <ShoppingBag aria-hidden="true" className="h-3.5 w-3.5" />;
}

function BanknoteIcon() {
  return <Banknote aria-hidden="true" className="h-3.5 w-3.5" />;
}

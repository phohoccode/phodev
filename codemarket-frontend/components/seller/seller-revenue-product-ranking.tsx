"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, Banknote, ShoppingBag } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import { ImageWithLoading } from "@/components/ui/image-with-loading";
import { buttonClassName } from "@/components/ui/button";
import { mediaUrl } from "@/lib/constants";
import { cn, formatCurrency } from "@/lib/utils";
import type { SellerRevenue } from "@/types/seller";

type RevenueProduct = SellerRevenue["topProducts"][number];

interface SellerRevenueProductRankingProps {
  products: readonly RevenueProduct[];
  loading?: boolean;
  refreshing?: boolean;
  error?: string;
  onRetry?: () => void;
}

export function SellerRevenueProductRanking({
  products,
  loading = false,
  refreshing = false,
  error,
  onRetry,
}: SellerRevenueProductRankingProps) {
  if (loading && products.length === 0) {
    return <SellerRevenueProductRankingSkeleton />;
  }

  if (error && products.length === 0) {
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
            <p className="font-black uppercase">
              Không thể tải sản phẩm tạo doanh thu cao nhất.
            </p>
            <p className="mt-1 text-sm font-semibold">
              Vui lòng thử lại để tải bảng xếp hạng.
            </p>
            {onRetry ? (
              <button
                type="button"
                className={buttonClassName("secondary", "mt-3 h-10")}
                onClick={onRetry}
              >
                Thử lại
              </button>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <EmptyState
        title="Chưa có sản phẩm tạo doanh thu."
        description="Dữ liệu sẽ xuất hiện khi sản phẩm của bạn có đơn hàng đã thanh toán."
      />
    );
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
            Không thể cập nhật bảng sản phẩm tạo doanh thu cao nhất.
          </span>
          {onRetry ? (
            <button
              type="button"
              className={buttonClassName("secondary", "h-10 w-fit")}
              onClick={onRetry}
            >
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
      <ol
        className="grid min-w-0 gap-3"
        aria-label="Xếp hạng sản phẩm tạo doanh thu cao nhất"
      >
        {products.map((product, index) => (
          <RevenueProductRankingRow
            key={product.productId}
            product={product}
            rank={index + 1}
          />
        ))}
      </ol>
    </div>
  );
}

function RevenueProductRankingRow({
  product,
  rank,
}: {
  product: RevenueProduct;
  rank: number;
}) {
  const canManage = product.isAvailable !== false;
  const statusLabel =
    product.isAvailable === false
      ? "Không còn khả dụng"
      : product.status === "admin_hidden"
        ? "Đã ẩn bởi quản trị viên"
        : product.status === "hidden"
          ? "Đã ẩn"
          : null;
  const showSlug = product.slug && product.slug !== product.productId;

  return (
    <li
      className={cn(
        "min-w-0 border-2 border-black p-3 transition-colors sm:p-4",
        rank === 1 ? "bg-acid/20" : "bg-paper hover:bg-white",
      )}
    >
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span
            className={cn(
              "grid h-10 w-12 shrink-0 place-items-center border-2 border-black text-sm font-black",
              rank === 1 ? "bg-acid" : "bg-white",
            )}
            aria-label={"Xếp hạng " + rank}
          >
            #{rank}
          </span>
          <div className="md:block hidden">
            <ImageWithLoading
              src={product.thumbnail ? mediaUrl(product.thumbnail) : undefined}
              alt={"Ảnh sản phẩm " + product.title}
              wrapperClassName="h-16 w-24 shrink-0 border-2 border-black bg-white"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <p
              className="line-clamp-2 break-words font-black text-black"
              title={product.title}
            >
              {product.title}
            </p>
            <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-muted">
              {showSlug ? (
                <span
                  className="max-w-full truncate"
                  title={"/" + product.slug}
                >
                  /{product.slug}
                </span>
              ) : null}
              {statusLabel ? (
                <span
                  className={cn(
                    "border border-black px-1.5 py-0.5 font-black uppercase",
                    product.isAvailable === false ? "bg-punch" : "bg-white",
                  )}
                >
                  {statusLabel}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:flex sm:shrink-0 sm:items-center sm:gap-5">
          <RankingMetric
            label="ĐÃ BÁN"
            value={product.sales.toLocaleString("vi-VN")}
            icon={<ShoppingBag aria-hidden="true" className="h-3.5 w-3.5" />}
          />
          <RankingMetric
            label="DOANH THU"
            value={formatCurrency(product.revenue)}
            icon={<Banknote aria-hidden="true" className="h-3.5 w-3.5" />}
          />
        </div>

        {canManage ? (
          <Link
            href={"/seller/products/" + product.productId + "/edit"}
            className={buttonClassName(
              "secondary",
              "h-10 w-full shrink-0 sm:w-auto",
            )}
            aria-label={"Mở quản lý sản phẩm " + product.title}
          >
            <span>Quản lý</span>
            <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
          </Link>
        ) : (
          <span className="text-xs font-black uppercase text-muted sm:max-w-28 sm:text-right">
            Không có thao tác
          </span>
        )}
      </div>
    </li>
  );
}

function RankingMetric({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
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

function SellerRevenueProductRankingSkeleton() {
  return (
    <div
      className="grid gap-3"
      aria-busy="true"
      aria-label="Đang tải bảng sản phẩm tạo doanh thu cao nhất"
      role="status"
    >
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="flex min-w-0 flex-col gap-3 border-2 border-black/10 bg-paper p-3 sm:flex-row sm:items-center sm:p-4"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="h-10 w-12 shrink-0 animate-pulse border-2 border-black/10 bg-white" />
            <span className="h-16 w-16 shrink-0 animate-pulse border-2 border-black/10 bg-white" />
            <div className="min-w-0 flex-1">
              <span className="block h-4 w-3/4 animate-pulse bg-black/10" />
              <span className="mt-2 block h-3 w-1/2 animate-pulse bg-black/10" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex sm:gap-5">
            <span className="h-9 w-20 animate-pulse bg-black/10" />
            <span className="h-9 w-28 animate-pulse bg-black/10" />
          </div>
          <span className="h-10 w-full animate-pulse bg-black/10 sm:w-28" />
        </div>
      ))}
    </div>
  );
}

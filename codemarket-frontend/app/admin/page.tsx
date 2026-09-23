"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Banknote,
  Boxes,
  CreditCard,
  Flag,
  MessageSquareWarning,
  Package,
  ReceiptText,
  RefreshCw,
  Scale,
  Store,
  Users,
} from "lucide-react";
import { AdminActionCard } from "@/components/admin/admin-action-card";
import { useAdminActionCounts } from "@/components/admin/admin-action-counts-context";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminStatCard } from "@/components/admin/admin-stat-card";
import { CompactProductRanking } from "@/components/product-ranking/compact-product-ranking";
import { buttonClassName } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { formatCurrency } from "@/lib/utils";
import type { AdminReport } from "@/types/admin";

export default function AdminOverviewPage() {
  const [report, setReport] = useState<AdminReport | null>(null);
  const [reportLoading, setReportLoading] = useState(true);
  const [reportError, setReportError] = useState(false);
  const [message, setMessage] = useState("");
  const [reportReloadKey, setReportReloadKey] = useState(0);
  const {
    counts,
    loading: actionCountsLoading,
    error: actionCountsError,
    refresh: refreshActionCounts,
  } = useAdminActionCounts();

  useEffect(() => {
    setReportLoading(true);
    setReportError(false);
    adminApi
      .reports()
      .then(setReport)
      .catch(() => {
        setReportError(true);
        setMessage("Không thể tải báo cáo quản trị.");
      })
      .finally(() => setReportLoading(false));
  }, [reportReloadKey]);

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">Bảng quản trị</p>
        <h1 className="mt-2 neo-page-title">Tổng quan</h1>
      </div>

      <section className="mb-8" aria-labelledby="admin-action-queues-title">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="admin-action-queues-title"
              className="mt-1 text-2xl font-black uppercase text-black"
            >
              Việc cần xử lý
            </h2>
          </div>
          {counts ? (
            <p className="border-2 border-black bg-acid px-3 py-2 text-sm font-black uppercase shadow-brutal-sm">
              {counts.total} việc đang chờ
            </p>
          ) : null}
        </div>

        {actionCountsLoading && !counts ? (
          <AdminLoadingState label="ĐANG TẢI VIỆC CẦN XỬ LÝ..." />
        ) : null}
        {!actionCountsLoading && !counts && actionCountsError ? (
          <AdminErrorState
            message="Không thể tải danh sách việc cần xử lý. Menu vẫn có thể sử dụng bình thường."
            onRetry={() => void refreshActionCounts()}
          />
        ) : null}
        {counts ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <AdminActionCard
                href="/admin/disputes"
                label="Tranh chấp"
                count={counts.disputes}
                description="Đang mở hoặc đang xem xét"
                tone="pink"
                icon={Scale}
              />
              <AdminActionCard
                href="/admin/payouts"
                label="Yêu cầu rút tiền"
                count={counts.payouts.totalActionable}
                description="Cần duyệt hoặc hoàn tất thanh toán"
                detail={`${counts.payouts.pendingReview} chờ duyệt · ${counts.payouts.approvedAwaitingPayment} chờ thanh toán`}
                tone="yellow"
                icon={CreditCard}
              />
              <AdminActionCard
                href="/admin/chat-reports"
                label="Báo cáo tin nhắn"
                count={counts.chatReports}
                description="Đang mở hoặc đang xử lý"
                tone="blue"
                icon={MessageSquareWarning}
              />
              <AdminActionCard
                href="/admin/reports"
                label="Báo cáo sản phẩm"
                count={counts.productReports}
                description="Đang chờ hoặc đang xem xét"
                tone="pink"
                icon={Flag}
              />
              <AdminActionCard
                href="/admin/products"
                label="Sản phẩm chờ duyệt"
                count={counts.pendingProducts}
                description="Người bán đã gửi để kiểm duyệt"
                tone="green"
                icon={Boxes}
              />
            </div>
            {actionCountsError ? (
              <button
                type="button"
                className="mt-3 inline-flex items-center gap-1.5 font-black uppercase text-black underline decoration-2 underline-offset-4 focus:outline-none focus:ring-4 focus:ring-acid"
                onClick={() => void refreshActionCounts()}
              >
                <RefreshCw aria-hidden="true" className="h-4 w-4" />
                Dữ liệu có thể đã cũ · Thử tải lại
              </button>
            ) : null}
          </>
        ) : null}
      </section>

      <div className="grid gap-4 md:grid-cols-5">
        <AdminStatCard
          label="Người dùng"
          value={
            reportLoading
              ? "Đang tải..."
              : reportError
                ? "—"
                : report?.users ?? 0
          }
          tone="yellow"
          icon={Users}
        />
        <AdminStatCard
          label="Người bán"
          value={
            reportLoading
              ? "Đang tải..."
              : reportError
                ? "—"
                : report?.sellers ?? 0
          }
          tone="blue"
          icon={Store}
        />
        <AdminStatCard
          label="Sản phẩm"
          value={
            reportLoading
              ? "Đang tải..."
              : reportError
                ? "—"
                : report?.products ?? 0
          }
          tone="pink"
          icon={Package}
        />
        <AdminStatCard
          label="Đơn hàng"
          value={
            reportLoading
              ? "Đang tải..."
              : reportError
                ? "—"
                : report?.orders ?? 0
          }
          tone="green"
          icon={ReceiptText}
        />
        <AdminStatCard
          label="Doanh thu"
          value={
            reportLoading
              ? "Đang tải..."
              : reportError
                ? "—"
                : formatCurrency(report?.totalRevenue ?? 0)
          }
          tone="yellow"
          icon={Banknote}
        />
      </div>
      <div className="mt-6 neo-card bg-white p-5">
        <div className="flex flex-col justify-between gap-3 border-b-2 border-black pb-3 sm:flex-row sm:items-start">
          <div>
            <h2 className="neo-card-title">Sản phẩm bán chạy</h2>
            <p className="mt-1 text-sm font-semibold text-muted">
              Xếp theo số lượng đã bán, toàn thời gian.
            </p>
          </div>
          <Link
            href="/admin/products"
            className={buttonClassName("secondary", "h-10 w-full sm:w-auto")}
          >
            <span>Xem tất cả</span>
            <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
          </Link>
        </div>
        <div className="mt-4">
          <CompactProductRanking
            items={(report?.topProducts ?? []).map((product) => ({
              id: product.id,
              title: product.title,
              slug: product.slug,
              thumbnail: product.thumbnail,
              soldCount: product.salesCount,
              secondaryText: product.seller?.shopName
                ? "bởi " + product.seller.shopName
                : null,
              availability: product.status,
              isAvailable: true,
              href: "/admin/products/" + product.id,
            }))}
            loading={reportLoading}
            error={reportError}
            onRetry={() => setReportReloadKey((current) => current + 1)}
            emptyTitle="Chưa có dữ liệu sản phẩm bán chạy."
            emptyDescription="Sản phẩm sẽ xuất hiện sau khi có đơn hàng đã thanh toán."
            ariaLabel="Sản phẩm bán chạy trên marketplace"
            errorMessage="Không thể tải dữ liệu sản phẩm bán chạy."
            showRevenue={false}
            skeletonCount={5}
          />
        </div>
      </div>
      <Toast message={message} type="error" />
    </div>
  );
}

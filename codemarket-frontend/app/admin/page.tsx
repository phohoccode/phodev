"use client";

import { useEffect, useState } from "react";
import {
  Banknote,
  Boxes,
  CreditCard,
  Flag,
  MessageSquareWarning,
  Package,
  ReceiptText,
  Scale,
  Store,
  Users,
} from "lucide-react";
import { AdminActionCard } from "@/components/admin/admin-action-card";
import { useAdminActionCounts } from "@/components/admin/admin-action-counts-context";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminStatCard } from "@/components/admin/admin-stat-card";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { formatCurrency } from "@/lib/utils";
import type { AdminReport } from "@/types/admin";

export default function AdminOverviewPage() {
  const [report, setReport] = useState<AdminReport | null>(null);
  const [reportLoading, setReportLoading] = useState(true);
  const [reportError, setReportError] = useState(false);
  const [message, setMessage] = useState("");
  const {
    counts,
    loading: actionCountsLoading,
    error: actionCountsError,
    refresh: refreshActionCounts,
  } = useAdminActionCounts();

  useEffect(() => {
    setReportError(false);
    adminApi
      .reports()
      .then(setReport)
      .catch((error) => {
        setReportError(true);
        setMessage(
          error instanceof Error
            ? error.message
            : "Không thể tải báo cáo quản trị",
        );
      })
      .finally(() => setReportLoading(false));
  }, []);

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
          <AdminLoadingState label="ĐANG TẢI HÀNG ĐỢI QUẢN TRỊ..." />
        ) : null}
        {!actionCountsLoading && !counts && actionCountsError ? (
          <AdminErrorState
            message="Không thể tải hàng đợi quản trị. Menu vẫn có thể sử dụng bình thường."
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
                label="Báo cáo trò chuyện"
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
                className="mt-3 font-black uppercase text-black underline decoration-2 underline-offset-4 focus:outline-none focus:ring-4 focus:ring-acid"
                onClick={() => void refreshActionCounts()}
              >
                Dữ liệu có thể đã cũ · Thử tải lại
              </button>
            ) : null}
          </>
        ) : null}
      </section>

      {reportLoading ? (
        <AdminLoadingState label="ĐANG TẢI BÁO CÁO QUẢN TRỊ..." />
      ) : null}
      {!reportLoading && reportError ? (
        <AdminErrorState
          message="Không thể tải báo cáo quản trị. Vui lòng thử lại trang."
        />
      ) : null}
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
        <h2 className="border-b-2 border-black pb-3 neo-card-title">
          Sản phẩm bán chạy
        </h2>
        <div className="mt-4 grid gap-3">
          {(report?.topProducts ?? []).map((product) => (
            <div
              key={product.id}
              className="border-2 border-black bg-paper p-3 shadow-brutal-sm"
            >
              <p className="font-black text-black">{product.title}</p>
              <p className="text-sm font-semibold text-muted">
                {product.salesCount} lượt bán
              </p>
            </div>
          ))}
          {!reportLoading && !reportError && report?.topProducts.length === 0 ? (
            <p className="font-semibold text-muted">
              Chưa có dữ liệu sản phẩm bán chạy.
            </p>
          ) : null}
        </div>
      </div>
      <Toast message={message} type="error" />
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { buttonClassName } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import {
  getRefundSourceLabel,
  getRefundStatusLabel,
} from "@/lib/refund-status";
import { formatCurrency } from "@/lib/utils";
import type { Refund, RefundStatus } from "@/types/refund";

const STATUS_OPTIONS: RefundStatus[] = [
  "REQUESTED",
  "APPROVED",
  "FAILED",
  "COMPLETED",
  "REJECTED",
];

export default function AdminRefundsPage() {
  const [items, setItems] = useState<Refund[]>([]);
  const [status, setStatus] = useState<RefundStatus | "">("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");

  async function load(page = 1, nextStatus = status) {
    try {
      setLoading(true);
      setLoadError("");
      const result = await adminApi.refunds({ page, status: nextStatus });
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Không thể tải danh sách hoàn tiền.",
      );
      setMessage(
        error instanceof Error
          ? error.message
          : "Không thể tải danh sách hoàn tiền.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(1, status);
  }, [status]);

  return (
    <div>
      <AdminPageHeader
        title="Yêu cầu hoàn tiền"
        description="Duyệt yêu cầu, theo dõi tiền người bán và xác nhận giao dịch hoàn tiền thủ công."
      />

      <label className="mb-5 grid max-w-sm gap-2">
        <span className="text-sm font-black uppercase">Trạng thái</span>
        <select
          value={status}
          disabled={loading}
          onChange={(event) =>
            setStatus(event.target.value as RefundStatus | "")
          }
          className="border-2 border-black bg-white px-3 py-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
        >
          <option value="">Tất cả trạng thái</option>
          {STATUS_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {getRefundStatusLabel(option)}
            </option>
          ))}
        </select>
      </label>

      {loading && items.length === 0 ? (
        <AdminLoadingState label="ĐANG TẢI YÊU CẦU HOÀN TIỀN..." />
      ) : null}
      {loading && items.length > 0 ? (
        <p className="mb-3 text-sm font-black uppercase text-muted" role="status">
          Đang cập nhật yêu cầu hoàn tiền...
        </p>
      ) : null}

      <div className="grid gap-4">
        {items.map((refund) => (
          <article key={refund.id} className="neo-card bg-white p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div className="min-w-0">
                <p className="font-black uppercase text-black">
                  {refund.order.orderNumber} · {refund.orderItem.productTitle}
                </p>
                <p className="mt-1 text-sm font-semibold text-muted">
                  {refund.buyer.email} → {refund.seller.shopName}
                </p>
                <p className="mt-2 text-xl font-black text-black">
                  {formatCurrency(refund.amount)}
                </p>
              </div>
              <StatusBadge
                value={refund.status}
                label={getRefundStatusLabel(refund.status)}
              />
            </div>
            <div className="mt-3 grid gap-1 text-sm font-semibold text-muted sm:grid-cols-2">
              <p>Nguồn: {getRefundSourceLabel(refund.source)}</p>
              <p>
                Yêu cầu: {new Date(refund.requestedAt).toLocaleString("vi-VN")}
              </p>
            </div>
            <Link
              href={`/admin/refunds/${refund.id}`}
              className={buttonClassName("yellow", "mt-4")}
            >
              Xem chi tiết
            </Link>
          </article>
        ))}
        {!items.length && !loading && !loadError ? (
          <AdminEmptyState title="Chưa có yêu cầu hoàn tiền." />
        ) : null}
        {!items.length && !loading && loadError ? (
          <AdminErrorState
            message="Không thể tải danh sách hoàn tiền. Vui lòng thử lại."
            onRetry={() => void load(meta.page, status)}
          />
        ) : null}
        {items.length > 0 && loadError ? (
          <AdminErrorState
            message="Không thể cập nhật danh sách hoàn tiền. Vui lòng thử lại."
            onRetry={() => void load(meta.page, status)}
          />
        ) : null}
      </div>

      <AdminPagination
        {...meta}
        disabled={loading}
        onPageChange={(page) => load(page, status)}
      />
      <Toast message={message} type="error" />
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import Link from "next/link";
import { Eye } from "lucide-react";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { buttonClassName } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { formatCurrency } from "@/lib/utils";
import { getPayoutStatusLabel } from "@/lib/i18n/status-mapper";
import type { PayoutRequest } from "@/types/seller";

const PAYOUT_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "paid",
  "cancelled",
] as const;

export default function AdminPayoutsPage() {
  const [items, setItems] = useState<PayoutRequest[]>([]);
  const [status, setStatus] = useState<string>("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");

  async function load(page = 1, nextStatus = status) {
    try {
      setLoading(true);
      setLoadError("");
      const result = await adminApi.payouts({ page, status: nextStatus });
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Không thể tải yêu cầu rút tiền.",
      );
      setMessage(
        error instanceof Error
          ? error.message
          : "Không thể tải yêu cầu rút tiền.",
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
        title="Yêu cầu rút tiền"
        toolbar={
          <label className="grid max-w-sm gap-2">
            <span className="text-sm font-black uppercase">Trạng thái</span>
            <select
              value={status}
              disabled={loading}
              onChange={(event) => setStatus(event.target.value)}
              className="border-2 border-black bg-white px-3 py-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="reconciliation">Cần đối soát</option>
              {PAYOUT_STATUSES.map((option) => (
                <option key={option} value={option}>
                  {getPayoutStatusLabel(option)}
                </option>
              ))}
            </select>
          </label>
        }
      />
      {loading && items.length === 0 ? (
        <AdminLoadingState label="ĐANG TẢI YÊU CẦU RÚT TIỀN..." />
      ) : null}
      {loading && items.length > 0 ? (
        <p className="mb-3 text-sm font-black uppercase text-muted" role="status">
          Đang cập nhật yêu cầu rút tiền...
        </p>
      ) : null}
      <div className="grid gap-4">
        {items.map((item) => (
          <article key={item.id} className="neo-card bg-white p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <p className="text-lg font-black text-black sm:text-xl">
                  {formatCurrency(item.amount)}
                </p>
                <p className="truncate text-sm font-semibold text-muted">
                  {item.seller?.shopName} - {item.bankName}
                </p>
              </div>
              <StatusBadge value={item.status} domain="payout" />
            </div>
            {item.issue?.status === 'OPEN' && <p className="mt-3 font-black">Người bán báo chưa nhận được tiền — cần đối soát</p>}
            <Link
              href={`/admin/payouts/${item.id}`}
              className={buttonClassName("yellow", "mt-4")}
            >
              <Eye aria-hidden="true" className="h-4 w-4 shrink-0" />
              Xem chi tiết
            </Link>
          </article>
        ))}
        {!items.length && !loading && !loadError ? (
          <AdminEmptyState title="Chưa có yêu cầu rút tiền." />
        ) : null}
        {!items.length && !loading && loadError ? (
          <AdminErrorState
            message="Không thể tải yêu cầu rút tiền. Vui lòng thử lại."
            onRetry={() => void load(meta.page, status)}
          />
        ) : null}
        {items.length > 0 && loadError ? (
          <AdminErrorState
            message="Không thể cập nhật yêu cầu rút tiền. Vui lòng thử lại."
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

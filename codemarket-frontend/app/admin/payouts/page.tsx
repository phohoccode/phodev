"use client";

import { useEffect, useState } from "react";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import Link from "next/link";
import { Clock3, Eye, Landmark, TriangleAlert } from "lucide-react";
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

const payoutListDateFormatter = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function formatPayoutListDate(value?: string | null) {
  if (!value) return "Chưa có thông tin";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "Chưa có thông tin"
    : payoutListDateFormatter.format(parsed);
}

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
          <article key={item.id} className="neo-card min-w-0 bg-white p-5">
            <div className="flex min-w-0 flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div className="min-w-0">
                <p className="text-2xl font-black tabular-nums text-black">
                  {formatCurrency(item.amount)}
                </p>
                <p className="mt-1 break-words text-sm font-semibold text-muted">
                  {item.seller?.shopName || "Người bán chưa có tên hiển thị"}
                </p>
              </div>
              <StatusBadge value={item.status} domain="payout" />
            </div>
            <dl className="mt-4 grid min-w-0 gap-0 border-y-2 border-black/10 sm:grid-cols-2 sm:gap-x-5">
              <div className="grid gap-1 border-b-2 border-black/10 py-3 sm:border-b-0">
                <dt className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-muted">
                  <Landmark aria-hidden="true" className="h-3.5 w-3.5" />
                  Tài khoản nhận
                </dt>
                <dd className="min-w-0 break-words font-bold">
                  {item.bankName} · {item.bankAccountNumber}
                </dd>
              </div>
              <div className="grid gap-1 py-3">
                <dt className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-muted">
                  <Clock3 aria-hidden="true" className="h-3.5 w-3.5" />
                  Gửi lúc
                </dt>
                <dd className="font-bold">{formatPayoutListDate(item.requestedAt)}</dd>
              </div>
              {item.paidAt ? (
                <div className="grid gap-1 border-t-2 border-black/10 py-3 sm:col-span-2">
                  <dt className="text-xs font-black uppercase tracking-wide text-muted">
                    Thời gian thanh toán
                  </dt>
                  <dd className="font-bold">{formatPayoutListDate(item.paidAt)}</dd>
                </div>
              ) : null}
            </dl>
            {item.issue?.status === "OPEN" ? (
              <p className="mt-4 flex items-start gap-2 border-2 border-black bg-acid/50 p-3 text-sm font-black">
                <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                Người bán báo chưa nhận được tiền — cần đối soát.
              </p>
            ) : null}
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

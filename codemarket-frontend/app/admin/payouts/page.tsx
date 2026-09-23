"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import {
  AdminFilterField,
  AdminListToolbar,
  adminFilterControlClassName,
} from "@/components/admin/admin-list-toolbar";
import Link from "next/link";
import { Clock3, Eye, Landmark, TriangleAlert } from "lucide-react";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { buttonClassName } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { getUserFacingErrorMessage } from "@/lib/api";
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
  const [q, setQ] = useState("");
  const appliedQRef = useRef("");
  const appliedStatusRef = useRef("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");

  async function load(
    page = 1,
    nextStatus = appliedStatusRef.current,
    nextQ = appliedQRef.current,
  ) {
    try {
      setLoading(true);
      setLoadError("");
      const result = await adminApi.payouts({
        page,
        status: nextStatus,
        q: nextQ.trim() || undefined,
      });
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      setLoadError(
        getUserFacingErrorMessage(error, "Không thể tải yêu cầu rút tiền."),
      );
      setMessage(
        getUserFacingErrorMessage(error, "Không thể tải yêu cầu rút tiền."),
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(1, "", "");
    // The initial request must not rerun on every draft filter edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    appliedQRef.current = q.trim();
    appliedStatusRef.current = status;
    void load(1, appliedStatusRef.current, appliedQRef.current);
  }

  function resetFilters() {
    setQ("");
    setStatus("");
    appliedQRef.current = "";
    appliedStatusRef.current = "";
    void load(1);
  }

  return (
    <div>
      <AdminPageHeader
        title="Yêu cầu rút tiền"
        toolbar={
          <AdminListToolbar
            onSubmit={submitFilters}
            onReset={resetFilters}
            canReset={Boolean(q.trim() || status)}
            loading={loading}
          >
            <AdminFilterField
              label="Tìm kiếm"
              className="min-w-0 flex-1 basis-full"
            >
              <Input
                value={q}
                onChange={(event) => setQ(event.target.value)}
                placeholder="Mã yêu cầu, cửa hàng, email..."
                aria-label="Tìm yêu cầu rút tiền"
              />
            </AdminFilterField>
            <AdminFilterField label="Trạng thái">
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                className={adminFilterControlClassName}
                aria-label="Lọc trạng thái rút tiền"
              >
                <option value="">Tất cả trạng thái</option>
                  <option value="reconciliation">Cần kiểm tra giao dịch</option>
                {PAYOUT_STATUSES.map((option) => (
                  <option key={option} value={option}>
                    {getPayoutStatusLabel(option)}
                  </option>
                ))}
              </select>
            </AdminFilterField>
          </AdminListToolbar>
        }
      />
      {loading && items.length === 0 ? (
        <AdminLoadingState label="ĐANG TẢI YÊU CẦU RÚT TIỀN..." />
      ) : null}
      {loading && items.length > 0 ? (
        <p
          className="mb-3 text-sm font-black uppercase text-muted"
          role="status"
        >
          Đang cập nhật yêu cầu rút tiền...
        </p>
      ) : null}
      <div className="grid gap-4">
        {items.map((item) => (
          <article key={item.id} className="neo-card min-w-0 bg-white p-5">
            <div className="flex min-w-0 flex-col justify-between gap-3 sm:flex-row items-start">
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
                <dd className="font-bold">
                  {formatPayoutListDate(item.requestedAt)}
                </dd>
              </div>
              {item.paidAt ? (
                <div className="grid gap-1 border-t-2 border-black/10 py-3 sm:col-span-2">
                  <dt className="text-xs font-black uppercase tracking-wide text-muted">
                    Thời gian thanh toán
                  </dt>
                  <dd className="font-bold">
                    {formatPayoutListDate(item.paidAt)}
                  </dd>
                </div>
              ) : null}
            </dl>
            {item.issue?.status === "OPEN" ? (
              <p className="mt-4 flex items-start gap-2 border-2 border-black bg-acid/50 p-3 text-sm font-black">
                <TriangleAlert
                  aria-hidden="true"
                  className="mt-0.5 h-4 w-4 shrink-0"
                />
                Người bán báo chưa nhận được tiền — cần kiểm tra giao dịch.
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
          <AdminEmptyState
            title={
              q.trim() || status
                ? "Không tìm thấy kết quả phù hợp."
                : "Chưa có yêu cầu rút tiền."
            }
          />
        ) : null}
        {!items.length && !loading && loadError ? (
          <AdminErrorState
            message="Không thể tải yêu cầu rút tiền. Vui lòng thử lại."
            onRetry={() => void load(meta.page)}
          />
        ) : null}
        {items.length > 0 && loadError ? (
          <AdminErrorState
            message="Không thể cập nhật yêu cầu rút tiền. Vui lòng thử lại."
            onRetry={() => void load(meta.page)}
          />
        ) : null}
      </div>
      <AdminPagination
        {...meta}
        disabled={loading}
        onPageChange={(page) => load(page)}
      />
      <Toast message={message} type="error" />
    </div>
  );
}

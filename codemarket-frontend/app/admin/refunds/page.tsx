"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Eye } from "lucide-react";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import {
  AdminFilterField,
  AdminListToolbar,
  adminFilterControlClassName,
} from "@/components/admin/admin-list-toolbar";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { buttonClassName } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { getUserFacingErrorMessage } from "@/lib/api";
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
  const [q, setQ] = useState("");
  const appliedQRef = useRef("");
  const appliedStatusRef = useRef<RefundStatus | "">("");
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
      const result = await adminApi.refunds({
        page,
        status: nextStatus,
        q: nextQ.trim() || undefined,
      });
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      setLoadError(
        getUserFacingErrorMessage(error, "Không thể tải danh sách hoàn tiền."),
      );
      setMessage(
        getUserFacingErrorMessage(error, "Không thể tải danh sách hoàn tiền."),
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
        title="Yêu cầu hoàn tiền"
        description="Duyệt yêu cầu, theo dõi tiền người bán và xác nhận giao dịch hoàn tiền thủ công."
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
                placeholder="Mã hoàn tiền, đơn hàng..."
                aria-label="Tìm yêu cầu hoàn tiền"
              />
            </AdminFilterField>
            <AdminFilterField label="Trạng thái">
              <select
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as RefundStatus | "")
                }
                className={adminFilterControlClassName}
                aria-label="Lọc trạng thái hoàn tiền"
              >
                <option value="">Tất cả trạng thái</option>
                {STATUS_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {getRefundStatusLabel(option)}
                  </option>
                ))}
              </select>
            </AdminFilterField>
          </AdminListToolbar>
        }
      />

      {loading && items.length === 0 ? (
        <AdminLoadingState label="ĐANG TẢI YÊU CẦU HOÀN TIỀN..." />
      ) : null}
      {loading && items.length > 0 ? (
        <p
          className="mb-3 text-sm font-black uppercase text-muted"
          role="status"
        >
          Đang cập nhật yêu cầu hoàn tiền...
        </p>
      ) : null}

      <div className="grid gap-4">
        {items.map((refund) => (
          <article key={refund.id} className="neo-card bg-white p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row items-start">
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
              <StatusBadge value={refund.status} domain="refund" />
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
                : "Chưa có yêu cầu hoàn tiền."
            }
          />
        ) : null}
        {!items.length && !loading && loadError ? (
          <AdminErrorState
            message="Không thể tải danh sách hoàn tiền. Vui lòng thử lại."
            onRetry={() => void load(meta.page)}
          />
        ) : null}
        {items.length > 0 && loadError ? (
          <AdminErrorState
            message="Không thể cập nhật danh sách hoàn tiền. Vui lòng thử lại."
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

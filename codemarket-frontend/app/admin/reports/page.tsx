"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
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
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { buttonClassName } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { productReportApi } from "@/lib/marketplace";
import { getUserFacingErrorMessage } from "@/lib/api";
import type { ProductReport, ProductReportStatus } from "@/types/marketplace";

export default function AdminProductReportsPage() {
  const [items, setItems] = useState<ProductReport[]>([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<ProductReportStatus | "">("");
  const appliedQRef = useRef("");
  const appliedStatusRef = useRef<ProductReportStatus | "">("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");

  async function load(
    nextPage = 1,
    nextQ = appliedQRef.current,
    nextStatus = appliedStatusRef.current,
  ) {
    try {
      setLoading(true);
      setLoadError("");
      const result = await productReportApi.adminList({
        q: nextQ.trim() || undefined,
        status: nextStatus || undefined,
        page: nextPage,
      });
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      setLoadError(
        getUserFacingErrorMessage(error, "Không thể tải báo cáo sản phẩm."),
      );
      setMessage(
        getUserFacingErrorMessage(error, "Không thể tải báo cáo sản phẩm."),
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(1);
  }, []);

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    appliedQRef.current = q.trim();
    appliedStatusRef.current = status;
    void load(1, appliedQRef.current, appliedStatusRef.current);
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
        title="Báo cáo sản phẩm"
        description="Quản lý báo cáo sản phẩm từ khách hàng"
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
                placeholder="Sản phẩm, người bán, email..."
                aria-label="Tìm báo cáo sản phẩm"
              />
            </AdminFilterField>
            <AdminFilterField label="Trạng thái">
              <select
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as ProductReportStatus | "")
                }
                className={adminFilterControlClassName}
                aria-label="Lọc trạng thái báo cáo"
              >
                <option value="">Tất cả trạng thái</option>
                <option value="pending">Đang chờ xử lý</option>
                <option value="reviewing">Đang xem xét</option>
                <option value="resolved">Đã xử lý</option>
                <option value="rejected">Bị từ chối</option>
              </select>
            </AdminFilterField>
          </AdminListToolbar>
        }
      />

      {loading && items.length === 0 ? (
        <AdminLoadingState label="ĐANG TẢI BÁO CÁO..." />
      ) : null}
      {!loading && loadError && items.length === 0 ? (
        <AdminErrorState
          message="Không thể tải báo cáo sản phẩm. Vui lòng thử lại."
          onRetry={() => void load(meta.page)}
        />
      ) : null}
      {!loading && !loadError && items.length === 0 ? (
        <AdminEmptyState
          title={
            q.trim() || status
              ? "Không tìm thấy kết quả phù hợp."
              : "Chưa có báo cáo sản phẩm."
          }
        />
      ) : null}

      <div className="grid gap-4">
        {items.map((item) => (
          <article key={item.id} className="neo-card bg-white p-5">
            <div className="flex flex-col justify-between items-start gap-3 sm:flex-row">
              <div className="min-w-0">
                <p
                  className="line-clamp-2 break-words text-lg font-black uppercase text-black sm:text-xl"
                  title={item.product.title}
                >
                  {item.product.title}
                </p>
                <p className="mt-1 break-all text-sm font-semibold text-muted">
                  {item.reporter.email} - {item.seller.shopName}
                </p>
              </div>
              <StatusBadge value={item.status} domain="product_report" />
            </div>
            <p className="mt-3 line-clamp-3 break-words font-semibold text-black">
              {item.description || "Không có mô tả"}
            </p>
            <Link
              href={`/admin/reports/${item.id}`}
              className={buttonClassName("yellow", "mt-4")}
            >
              Xem chi tiết
              <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
            </Link>
          </article>
        ))}
      </div>

      {loading && items.length > 0 ? (
        <p
          className="mt-3 text-sm font-black uppercase text-muted"
          role="status"
        >
          Đang cập nhật báo cáo...
        </p>
      ) : null}
      {loadError && items.length > 0 ? (
        <AdminErrorState
          message="Không thể cập nhật báo cáo sản phẩm. Vui lòng thử lại."
          onRetry={() => void load(meta.page)}
        />
      ) : null}
      <AdminPagination
        {...meta}
        disabled={loading}
        onPageChange={(page) => load(page)}
      />
      <Toast message={message} type="error" />
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Filter, Loader2 } from "lucide-react";
import { AdminEmptyState } from "@/components/admin/admin-empty-state";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import Link from "next/link";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button, buttonClassName } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toast } from "@/components/ui/toast";
import { productReportApi } from "@/lib/marketplace";
import type { ProductReport, ProductReportStatus } from "@/types/marketplace";

export default function AdminProductReportsPage() {
  const [items, setItems] = useState<ProductReport[]>([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<ProductReportStatus | "">("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");

  async function load(nextPage = 1) {
    try {
      setLoading(true);
      setLoadError("");
      const result = await productReportApi.adminList({
        q,
        status: status || undefined,
        page: nextPage,
      });
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Không thể tải báo cáo sản phẩm.",
      );
      setMessage(
        error instanceof Error
          ? error.message
          : "Không thể tải báo cáo sản phẩm.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(1);
  }, []);

  return (
    <div>
      <AdminPageHeader
        title="Báo cáo sản phẩm"
        description="Quản lý báo cáo sản phẩm từ khách hàng"
        toolbar={
          <div className="grid gap-3 md:grid-cols-[1fr_220px_auto]">
            <Input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Tìm sản phẩm, người bán hoặc người dùng"
            />
            <select
              value={status}
              disabled={loading}
              onChange={(event) =>
                setStatus(event.target.value as ProductReportStatus | "")
              }
              className="border-2 border-black bg-white px-3 py-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="pending">Chờ xử lý</option>
              <option value="reviewing">Đang xem xét</option>
              <option value="resolved">Đã xử lý</option>
              <option value="rejected">Từ chối</option>
            </select>
            <Button type="button" disabled={loading} onClick={() => load(1)}>
              {loading ? (
                <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <Filter aria-hidden="true" className="h-4 w-4 shrink-0" />
              )}
              {loading ? "Đang lọc..." : "Lọc"}
            </Button>
          </div>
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
        <AdminEmptyState title="Chưa có báo cáo sản phẩm." />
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
            </Link>
          </article>
        ))}
      </div>

      {loading && items.length > 0 ? (
        <p className="mt-3 text-sm font-black uppercase text-muted" role="status">
          Đang cập nhật báo cáo...
        </p>
      ) : null}
      {loadError && items.length > 0 ? (
        <AdminErrorState
          message="Không thể cập nhật báo cáo sản phẩm. Vui lòng thử lại."
          onRetry={() => void load(meta.page)}
        />
      ) : null}
      <AdminPagination {...meta} disabled={loading} onPageChange={load} />
      <Toast message={message} type="error" />
    </div>
  );
}

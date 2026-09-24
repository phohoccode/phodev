"use client";

import { useEffect, useState } from "react";
import { ErrorState } from "@/components/common/error-state";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Filter, Loader2 } from "lucide-react";
import { AdminPagination, pageMeta } from "@/components/admin/admin-pagination";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button, buttonClassName } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { productReportApi } from "@/lib/marketplace";
import { getUserFacingErrorMessage } from "@/lib/api";
import type { MyProductReport, ProductReportStatus } from "@/types/marketplace";

const reasonLabels: Record<string, string> = {
  copyright: "Vi phạm bản quyền",
  broken_file: "Tệp lỗi/sai mô tả",
  spam_or_scam: "Spam/lừa đảo",
  inappropriate: "Không phù hợp",
  other: "Lý do khác",
};

export default function MyReportsPage() {
  const [items, setItems] = useState<MyProductReport[]>([]);
  const [status, setStatus] = useState<ProductReportStatus | "">("");
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");

  async function load(page = 1) {
    try {
      setLoading(true);
      setLoadError("");
      const result = await productReportApi.mine({
        status: status || undefined,
        page,
      });
      setItems(result.items);
      setMeta(pageMeta(result));
    } catch (error) {
      setLoadError(
        getUserFacingErrorMessage(error, "Không thể tải báo cáo của bạn."),
      );
      setMessage(
        getUserFacingErrorMessage(error, "Không thể tải báo cáo của bạn."),
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(1);
  }, []);

  return (
    <div className="mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-black">Tài khoản</p>
        <h1 className="mt-2 neo-page-title">Báo cáo của tôi</h1>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <select
            value={status}
            disabled={loading}
            onChange={(event) =>
              setStatus(event.target.value as ProductReportStatus | "")
            }
            className="border-2 border-black bg-white px-3 py-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="pending">Đang chờ</option>
            <option value="reviewing">Đang xem xét</option>
            <option value="resolved">Đã xử lý</option>
            <option value="rejected">Bị từ chối</option>
          </select>
          <Button type="button" disabled={loading} onClick={() => load(1)}>
            {loading ? (
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
            ) : (
              <Filter aria-hidden="true" className="h-4 w-4" />
            )}
            {loading ? "Đang lọc..." : "Lọc"}
          </Button>
        </div>
      </div>

      {loading && items.length === 0 ? (
        <div className="neo-card bg-white p-6 font-black uppercase">
          Đang tải báo cáo...
        </div>
      ) : null}
      {loading && items.length > 0 ? (
        <p className="mb-3 text-sm font-black uppercase text-muted" role="status">
          Đang cập nhật báo cáo...
        </p>
      ) : null}

      {!loading && loadError ? (
        <ErrorState message="Không thể tải báo cáo của tôi. Vui lòng thử lại." />
      ) : null}
      {!loading && !loadError && items.length === 0 ? (
        <div className="neo-card bg-white p-8 text-center">
          <h2 className="neo-card-title">Bạn chưa gửi báo cáo nào.</h2>
          <Link href="/products" className={buttonClassName("yellow", "mt-5")}>
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Quay lại danh sách sản phẩm
          </Link>
        </div>
      ) : null}

      <div className="grid gap-4">
        {items.map((item) => (
          <article key={item.id} className="neo-card bg-white p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row items-start">
              <div className="min-w-0">
                <p
                  className="line-clamp-2 break-words text-lg font-black uppercase text-black sm:text-xl"
                  title={item.productName}
                >
                  {item.productName}
                </p>
                <p className="mt-1 text-sm font-semibold text-muted">
                  {reasonLabels[item.reason] ?? "Lý do khác"} -{" "}
                  {new Date(item.createdAt).toLocaleDateString("vi-VN")}
                </p>
                <p
                  className="mt-1 truncate text-sm font-semibold text-muted"
                  title={item.sellerName ?? ""}
                >
                  {item.sellerName ?? "Người bán"}
                </p>
              </div>
                  <StatusBadge value={item.status} domain="product_report" />
            </div>
            <p className="mt-3 line-clamp-2 break-words font-semibold text-black">
              {item.description || "Không có mô tả"}
            </p>
            <Link
              href={`/dashboard/reports/${item.id}`}
              className={buttonClassName("yellow", "mt-4")}
            >
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
              Xem chi tiết
            </Link>
          </article>
        ))}
      </div>

      <AdminPagination {...meta} disabled={loading} onPageChange={load} />
      <Toast message={message} type="error" />
    </div>
  );
}

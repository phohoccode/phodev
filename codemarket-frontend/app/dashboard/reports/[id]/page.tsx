"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { StatusBadge } from "@/components/admin/status-badge";
import { buttonClassName } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { productReportApi } from "@/lib/marketplace";
import { getUserFacingErrorMessage } from "@/lib/api";
import type { MyProductReport } from "@/types/marketplace";

const reasonLabels: Record<string, string> = {
  copyright: "Nội dung vi phạm bản quyền",
  broken_file: "Tệp lỗi/không đúng mô tả",
  spam_or_scam: "Spam/lừa đảo",
  inappropriate: "Nội dung không phù hợp",
  other: "Lý do khác",
};

export default function MyReportDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [report, setReport] = useState<MyProductReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function load() {
      try {
        setReport(await productReportApi.myDetail(id));
      } catch (error) {
        setMessage(
          getUserFacingErrorMessage(error, "Không thể tải chi tiết báo cáo."),
        );
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [id]);

  if (loading) {
    return (
      <div className="mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
        <div className="neo-card bg-white p-6 font-black uppercase">
          Đang tải báo cáo...
        </div>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
        <div className="neo-card bg-white p-6 font-black uppercase">
          Không tìm thấy báo cáo.
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[90rem] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
      <div className="neo-panel mb-6 bg-paper p-6">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge value={report.status} domain="product_report" />
          <StatusBadge
            value={report.reason}
            label={reasonLabels[report.reason] ?? "Lý do khác"}
          />
        </div>
        <h1 className="mt-3 neo-page-title">{report.productName}</h1>
        <p
          className="mt-2 truncate font-semibold text-muted"
          title={report.sellerName ?? ""}
        >
          {report.sellerName ?? "Người bán"}
        </p>
      </div>

      <section className="neo-card bg-white p-5">
        <div className="grid gap-4">
          <div>
            <p className="text-sm font-black uppercase text-muted">Lý do</p>
            <p className="mt-1 break-words font-black text-black">
              {reasonLabels[report.reason] ?? "Lý do khác"}
            </p>
          </div>
          <div>
            <p className="text-sm font-black uppercase text-muted">
              Mô tả đã gửi
            </p>
            <p className="mt-1 break-words font-semibold text-black">
              {report.description || "Không có mô tả"}
            </p>
          </div>
          <div>
            <p className="text-sm font-black uppercase text-muted">
              Ghi chú quản trị viên
            </p>
            <p className="mt-1 break-words font-semibold text-black">
              {report.adminNote || "Chưa có ghi chú"}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <p className="font-semibold">
              Ngày gửi: {new Date(report.createdAt).toLocaleString("vi-VN")}
            </p>
            <p className="font-semibold">
              Ngày xử lý:{" "}
              {report.resolvedAt
                ? new Date(report.resolvedAt).toLocaleString("vi-VN")
                : "Chưa xử lý"}
            </p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            href="/dashboard/reports"
            className={buttonClassName("secondary")}
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
            Quay lại
          </Link>
          <Link
            href={`/products/${report.productSlug}`}
            className={buttonClassName("yellow")}
          >
            Xem sản phẩm
            <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" />
          </Link>
        </div>
      </section>
      <Toast message={message} type="error" />
    </div>
  );
}

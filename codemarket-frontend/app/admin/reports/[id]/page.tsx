"use client";

import { useEffect, useState } from "react";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowRight, EyeOff, Search, ShieldCheck, XCircle } from "lucide-react";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ActionMenu } from "@/components/ui/action-menu";
import { Toast } from "@/components/ui/toast";
import { productReportApi } from "@/lib/marketplace";
import { getUserFacingErrorMessage } from "@/lib/api";
import { formatStatus } from "@/lib/utils";
import { getStatusLabel } from "@/lib/status-presentation";
import type { ProductReport, ProductReportStatus } from "@/types/marketplace";

export default function AdminProductReportDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [report, setReport] = useState<ProductReport | null>(null);
  const [adminNote, setAdminNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [confirmHide, setConfirmHide] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState<
    "resolved" | "rejected" | null
  >(null);

  async function load() {
    try {
      setLoading(true);
      const next = await productReportApi.adminDetail(id);
      setReport(next);
      setAdminNote(next.adminNote ?? "");
    } catch (error) {
      setToastType("error");
      setMessage(
        getUserFacingErrorMessage(error, "Không thể tải báo cáo."),
      );
    } finally {
      setLoading(false);
    }
  }

  async function update(status: ProductReportStatus) {
    try {
      setSaving(true);
      setReport(await productReportApi.adminUpdate(id, { status, adminNote }));
      setToastType("success");
      setMessage("Đã cập nhật báo cáo.");
    } catch (error) {
      setToastType("error");
      setMessage(
        getUserFacingErrorMessage(error, "Không thể cập nhật báo cáo."),
      );
    } finally {
      setSaving(false);
      window.setTimeout(() => setMessage(""), 2600);
    }
  }

  async function hideProduct() {
    try {
      setSaving(true);
      setReport(await productReportApi.hideProduct(id));
      setToastType("success");
      setMessage("Đã ẩn sản phẩm và xử lý báo cáo.");
      setConfirmHide(false);
    } catch (error) {
      setToastType("error");
      setMessage(
        getUserFacingErrorMessage(error, "Không thể ẩn sản phẩm."),
      );
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    void load();
  }, [id]);

  if (loading) return <AdminLoadingState label="ĐANG TẢI BÁO CÁO..." />;
  if (!report)
    return (
      <div className="neo-card bg-white p-6 font-black uppercase">
        Không tìm thấy báo cáo.
      </div>
    );

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <p className="text-sm font-black uppercase text-muted">
          Báo cáo sản phẩm
        </p>
        <h1 className="mt-2 neo-page-title">{report.product.title}</h1>
      </div>

      <section className="neo-card bg-white p-5">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge value={report.status} domain="product_report" />
          <StatusBadge
            value={report.reason}
            presentation={{
              label: formatStatus(report.reason),
              variant: "neutral",
            }}
          />
          <Link
            className="inline-flex items-center gap-1.5 font-black underline decoration-4 underline-offset-4"
            href={`/products/${report.product.slug}`}
          >
            Xem sản phẩm
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>
        <div className="mt-5 grid gap-3 font-semibold">
          <p className="break-all">Người báo cáo: {report.reporter.email}</p>
          <p className="break-words">Người bán: {report.seller.shopName}</p>
          <p className="break-words">Mô tả: {report.description || "-"}</p>
        </div>
        <label className="mt-5 grid gap-2">
          <span className="text-sm font-black uppercase">
            Ghi chú quản trị viên
          </span>
          <textarea
            disabled={
              report.status === "rejected" || report.status === "resolved"
            }
            value={adminNote}
            onChange={(event) => setAdminNote(event.target.value)}
            rows={4}
            className="border-2 border-black disabled:opacity-80 disabled:cursor-not-allowed bg-white p-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
          />
        </label>
        <div className="mt-5 flex flex-wrap gap-2">
          {report.status === "pending" && (
            <Button
              type="button"
              variant="secondary"
              disabled={saving}
              onClick={() => update("reviewing")}
            >
              <Search aria-hidden="true" className="h-4 w-4 shrink-0" />
              Đang xem xét
            </Button>
          )}
          {report.status === "reviewing" && (
            <>
              <Button
                type="button"
                variant="yellow"
                disabled={saving}
                onClick={() => setConfirmStatus("resolved")}
              >
                <ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0" />
                Xử lý xong
              </Button>
              <ActionMenu
                label={`Thao tác khác cho báo cáo ${report.product.title}`}
                items={[
                  {
                    key: "reject",
                    label: "Từ chối báo cáo",
                    icon: <XCircle aria-hidden="true" className="h-4 w-4" />,
                    destructive: true,
                    separatorBefore: false,
                    onSelect: () => setConfirmStatus("rejected"),
                  },
                  {
                    key: "hide",
                    label: "Ẩn sản phẩm",
                    icon: <EyeOff aria-hidden="true" className="h-4 w-4" />,
                    destructive: true,
                    disabled: saving || report.product.status === "hidden",
                    onSelect: () => {
                      if (report.product.status === "hidden") return;
                      setConfirmHide(true);
                    },
                  },
                ]}
              />
            </>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={confirmHide}
        title="Ẩn sản phẩm"
        description="Ẩn sản phẩm này khỏi marketplace và đánh dấu báo cáo đã xử lý?"
        confirmText="Ẩn sản phẩm"
        cancelText="Hủy"
        variant="danger"
        loading={saving}
        onConfirm={hideProduct}
        onClose={() => setConfirmHide(false)}
      />
      <ConfirmDialog
        open={Boolean(confirmStatus)}
        title={
          confirmStatus === "resolved"
            ? "Giải quyết báo cáo này?"
            : "Từ chối báo cáo này?"
        }
        description={
          confirmStatus === "resolved"
            ? "Báo cáo sẽ được đánh dấu đã xử lý theo ghi chú của quản trị viên."
            : "Báo cáo sẽ được đóng với kết quả từ chối."
        }
        confirmText={
          confirmStatus === "resolved"
            ? "Giải quyết báo cáo"
            : "Từ chối báo cáo"
        }
        variant={confirmStatus === "rejected" ? "danger" : "default"}
        loading={saving}
        onConfirm={() => {
          if (!confirmStatus) return;
          return update(confirmStatus).then(() => setConfirmStatus(null));
        }}
        onClose={() => {
          if (!saving) setConfirmStatus(null);
        }}
      >
        <div className="border-2 border-black bg-paper p-3 text-sm font-bold shadow-brutal-sm">
          <p>Sản phẩm: {report.product.title}</p>
          <p>Người bán: {report.seller.shopName}</p>
          <p>
            Trạng thái hiện tại:{" "}
            {getStatusLabel("product_report", report.status)}
          </p>
        </div>
      </ConfirmDialog>
      <Toast message={message} type={toastType} />
    </div>
  );
}

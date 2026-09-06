"use client";

import { useEffect, useState } from "react";
import { AdminLoadingState } from "@/components/admin/admin-loading-state";
import { useParams } from "next/navigation";
import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ConfirmationSummary } from "@/components/ui/confirmation-summary";
import { Toast } from "@/components/ui/toast";
import { adminApi } from "@/lib/admin";
import { getPayoutStatusLabel } from "@/lib/i18n/status-mapper";
import { formatCurrency } from "@/lib/utils";
import type { PayoutRequest } from "@/types/seller";

type Action = "approve" | "reject" | "paid";

export default function AdminPayoutDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [payout, setPayout] = useState<PayoutRequest | null>(null);
  const [adminNote, setAdminNote] = useState("");
  const [payoutReference, setPayoutReference] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [action, setAction] = useState<Action | null>(null);

  async function load() {
    try {
      setLoading(true);
      const next = await adminApi.payout(id);
      setPayout(next);
      setAdminNote(next.adminNote ?? "");
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Không thể tải yêu cầu rút tiền.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function runAction() {
    if (!action) return;
    try {
      setSaving(true);
      const next =
        action === "approve"
          ? await adminApi.approvePayout(id)
          : action === "reject"
            ? await adminApi.rejectPayout(id, adminNote)
            : await adminApi.markPayoutPaid(id, {
                payoutProvider: "manual",
                payoutReference,
                adminNote,
              });
      setPayout(next);
      setToastType("success");
      setMessage("Đã cập nhật yêu cầu rút tiền.");
      setAction(null);
    } catch (error) {
      setToastType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Không thể cập nhật yêu cầu rút tiền.",
      );
    } finally {
      setSaving(false);
      window.setTimeout(() => setMessage(""), 2600);
    }
  }

  useEffect(() => {
    void load();
  }, [id]);

  if (loading)
    return <AdminLoadingState label="ĐANG TẢI YÊU CẦU RÚT TIỀN..." />;
  if (!payout)
    return (
      <div className="neo-card bg-white p-6 font-black uppercase">
        Không tìm thấy yêu cầu rút tiền.
      </div>
    );

  return (
    <div>
      <div className="neo-panel mb-6 bg-paper p-6">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge value={payout.status} domain="payout" />
        </div>
        <h1 className="mt-3 neo-page-title">{formatCurrency(payout.amount)}</h1>
        <p className="mt-2 font-semibold text-muted">
          {payout.seller?.shopName}
        </p>
      </div>

      <section className="neo-card bg-white p-5">
        <div className="grid gap-3 font-semibold">
          <p>Ngân hàng: {payout.bankName}</p>
          <p className="break-all">Số tài khoản: {payout.bankAccountNumber}</p>
          <p>Chủ tài khoản: {payout.bankAccountName}</p>
        </div>
        <label className="mt-5 grid gap-2">
          <span className="text-sm font-black uppercase">Ghi chú quản trị viên</span>
          <textarea
            value={adminNote}
            onChange={(e) => setAdminNote(e.target.value)}
            rows={3}
            className="border-2 border-black bg-white p-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
          />
        </label>
        <label className="mt-4 grid gap-2">
          <span className="text-sm font-black uppercase">
            Mã tham chiếu chuyển khoản
          </span>
          <input
            value={payoutReference}
            onChange={(e) => setPayoutReference(e.target.value)}
            className="border-2 border-black bg-white p-3 font-bold shadow-brutal-sm outline-none focus:ring-4 focus:ring-acid"
          />
        </label>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="yellow"
            disabled={saving || payout.status !== "pending"}
            onClick={() => setAction("approve")}
          >
            Duyệt
          </Button>
          <Button
            type="button"
            variant="pink"
            disabled={saving || payout.status !== "pending"}
            onClick={() => setAction("reject")}
          >
            Từ chối
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={saving || payout.status !== "approved"}
            onClick={() => setAction("paid")}
          >
            Đã thanh toán
          </Button>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(action)}
        title={
          action === "approve"
            ? "Duyệt yêu cầu rút tiền?"
            : action === "reject"
              ? "Từ chối yêu cầu rút tiền?"
              : "Xác nhận đã thanh toán?"
        }
        description={
          action === "paid"
            ? "Chỉ tiếp tục sau khi bạn đã thực sự chuyển tiền đến đúng tài khoản người bán."
            : "Thao tác sẽ cập nhật trạng thái yêu cầu và lưu lại lịch sử xử lý."
        }
        confirmText={
          action === "approve"
            ? "Duyệt yêu cầu"
            : action === "reject"
              ? "Từ chối"
              : "Đánh dấu đã thanh toán"
        }
        cancelText="Hủy"
        variant={action === "reject" ? "danger" : "default"}
        loading={saving}
        onConfirm={runAction}
        onClose={() => setAction(null)}
      >
        <ConfirmationSummary
          items={[
            { label: "Người bán", value: payout.seller?.shopName ?? "-" },
            { label: "Số tiền", value: formatCurrency(payout.amount) },
            { label: "Ngân hàng", value: payout.bankName },
            {
              label: "Tài khoản",
              value: `******${payout.bankAccountNumber.slice(-4)}`,
            },
            {
              label: "Trạng thái hiện tại",
              value: getPayoutStatusLabel(payout.status),
            },
            ...(payout.payoutReference
              ? [{ label: "Mã tham chiếu", value: payout.payoutReference }]
              : []),
          ]}
        />
      </ConfirmDialog>
      <Toast message={message} type={toastType} />
    </div>
  );
}
